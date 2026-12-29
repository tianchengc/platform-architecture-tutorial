import { JSDOM } from 'jsdom';

const window = new JSDOM('', { url: 'https://tutorial.invalid/' }).window;
globalThis.window = window;
globalThis.document = window.document;
const { default: mermaid } = await import('mermaid');
mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  flowchart: { htmlLabels: false },
});

export function plainDiagramLabel(value) {
  const scratch = document.createElement('div');
  scratch.innerHTML = String(value ?? '').replace(/<br\s*\/?\s*>/gi, '\n');
  return (scratch.textContent ?? '').replace(/\x60|\*\*/g, '').trim();
}

export async function diagramModel(source) {
  // Mermaid's own parser handles aliases, groups, edge labels, and sequence notation.
  const parsed = await mermaid.mermaidAPI.getDiagramFromText(source);
  if (parsed.type.startsWith('flowchart')) {
    const graph = parsed.db.getData();
    return {
      type: 'flow',
      direction: parsed.db.getDirection(),
      nodes: graph.nodes.filter(({ isGroup }) => !isGroup).map(({ id, label, shape }) => ({
        id, label: plainDiagramLabel(label || id), shape,
      })),
      edges: graph.edges.map(({ start, end, label, arrowTypeStart, arrowTypeEnd, pattern }) => ({
        start, end, label: plainDiagramLabel(label),
        arrow: arrowTypeEnd === 'arrow_point', arrowStart: arrowTypeStart === 'arrow_point', dotted: pattern === 'dotted',
      })),
    };
  }
  if (parsed.type === 'sequence') {
    const actors = [...parsed.db.getActors()].map(([id, actor]) => ({
      id, label: plainDiagramLabel(actor.description || actor.name || id),
    }));
    return {
      type: 'sequence',
      nodes: actors,
      messages: parsed.db.getMessages().filter(({ from, to }) => from && to).map((entry) => ({
        start: entry.from, end: entry.to, label: plainDiagramLabel(entry.message), dotted: entry.type === 1,
      })),
    };
  }
  throw new Error(`No video renderer is available for Mermaid ${parsed.type}.`);
}
