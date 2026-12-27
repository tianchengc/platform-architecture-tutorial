import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = 'src/content/docs';
const generated = [path.join(root, 'sessions'), path.join(root, 'lessons')];
for (const folder of generated) {
  rmSync(folder, { force: true, recursive: true });
  mkdirSync(folder, { recursive: true });
}

const quoteYaml = (value) => JSON.stringify(value);
function writePage(filename, heading, description, body, template) {
  const page = `---\ntitle: ${quoteYaml(heading)}\ndescription: ${quoteYaml(description)}\ntemplate: ${template}\ntableOfContents: false\n---\n\n${body}\n`;
  writeFileSync(path.join(root, filename), page);
}

const entries = readdirSync('content').filter((file) => /^session-\d+\.json$/.test(file)).sort();
for (const filename of entries) {
  const session = JSON.parse(readFileSync('content/' + filename, 'utf8'));
  const dataImport = `import session from '../../../../content/${filename}';`;
  writePage(`sessions/${session.number}.mdx`, `Session ${session.number} · ${session.title}`, session.description,
    `import Session from '../../../components/Session.astro';\n${dataImport}\n\n<Session session={session} />`, 'doc');
  session.nodes.forEach((node, index) => {
    writePage(`lessons/${node.id.replaceAll('.', '-')}.mdx`, `${node.id} · ${node.title}`, node.description,
      `import Lesson from '../../../components/Lesson.astro';\n${dataImport}\n\n<Lesson session={session} index={${index}} />`, 'doc');
  });
}
