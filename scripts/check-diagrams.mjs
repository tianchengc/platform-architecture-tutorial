import { loadCatalog } from '../src/lib/catalog.mjs';
import { diagramModel } from './media/diagram-data.mjs';

const { available } = loadCatalog();
const errors = [];
let count = 0;
for (const session of available) {
  const diagrams = [
    ...session.diagrams.map((diagram) => ({ diagram, label: `Session ${session.number}, ${diagram.id}` })),
    { diagram: session.lab?.answerDiagram, label: `Session ${session.number} worked lab` },
    { diagram: session.teachback.answerDiagram, label: `Session ${session.number} teach-back` },
    ...session.nodes.filter((node) => node.exerciseDiagram)
      .map((node) => ({ diagram: node.exerciseDiagram, label: `Lesson ${node.id} worked exercise` })),
    ...session.nodes.filter((node) => node.explainDiagram && typeof node.explainDiagram !== 'string')
      .map((node) => ({ diagram: node.explainDiagram, label: `Lesson ${node.id} short explanation` })),
  ];
  for (const { diagram, label } of diagrams.filter((entry) => entry.diagram)) {
    count++;
    try {
      const { nodes } = await diagramModel(diagram.mermaid);
      const ids = new Set(nodes.map(({ id }) => id));
      if (!ids.size) errors.push(`${label}: diagram has no visible nodes.`);
      for (const { title, focusNodes = [] } of diagram.steps) {
        const missing = focusNodes.filter((id) => !ids.has(id));
        if (missing.length) errors.push(`${label}, ${title}: unrecognised focus nodes ${missing.join(', ')}.`);
      }
    } catch (error) {
      errors.push(`${label}: ${error.message}`);
    }
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Parsed ${count} Mermaid diagrams and verified their walkthrough node IDs.`);
}
