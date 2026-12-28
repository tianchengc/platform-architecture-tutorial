import { loadCatalog } from '../src/lib/catalog.mjs';
import { diagramModel } from './media/diagram-data.mjs';

const { available } = loadCatalog();
const errors = [];
let count = 0;
for (const session of available) {
  for (const diagram of session.diagrams) {
    count++;
    const label = `Session ${session.number}, ${diagram.id}`;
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
