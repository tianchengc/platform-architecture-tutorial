import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadCatalog } from '../src/lib/catalog.mjs';
import { lessonSlug, sessionSlug } from '../src/lib/routes.mjs';

const root = 'src/content/docs';
const generated = [path.join(root, 'sessions'), path.join(root, 'lessons')];
for (const folder of generated) {
  rmSync(folder, { force: true, recursive: true });
  mkdirSync(folder, { recursive: true });
}

const quoteYaml = (value) => JSON.stringify(value);
function writePage(filename, heading, description, body, template) {
  const page = `---\ntitle: ${quoteYaml(heading)}\ndescription: ${quoteYaml(description)}\ntemplate: ${template}\ntableOfContents: false\nprev: false\nnext: false\n---\n\n${body}\n`;
  writeFileSync(path.join(root, filename), page);
}

for (const session of loadCatalog().available) {
  const { filename } = session;
  const dataImport = `import session from '../../../../content/${filename}';`;
  writePage(`${sessionSlug(session.number)}.mdx`, `Session ${session.number} · ${session.title}`, session.description,
    `import Session from '../../../components/Session.astro';\n${dataImport}\n\n<Session session={session} />`, 'doc');
  session.nodes.forEach((node, index) => {
    writePage(`${lessonSlug(node.id)}.mdx`, `${node.id} · ${node.title}`, node.description,
      `import Lesson from '../../../components/Lesson.astro';\n${dataImport}\n\n<Lesson session={session} index={${index}} />`, 'doc');
  });
}
