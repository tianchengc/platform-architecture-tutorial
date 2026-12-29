import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadCatalog } from '../src/lib/catalog.mjs';
import { assetHref, lessonPreviewPath, lessonSlug, sessionSlug } from '../src/lib/routes.mjs';
import { renderLessonPreview } from './lesson-preview-image.mjs';

const root = 'src/content/docs';
const site = process.env.TUTORIAL_SITE || 'http://localhost:4321';
const base = process.env.TUTORIAL_BASE || '/';
const generated = [path.join(root, 'sessions'), path.join(root, 'lessons'), 'public/lesson-previews'];
for (const folder of generated) {
  rmSync(folder, { force: true, recursive: true });
  mkdirSync(folder, { recursive: true });
}

const quoteYaml = (value) => JSON.stringify(value);
function writePage(filename, heading, description, body, head = []) {
  const page = `---\ntitle: ${quoteYaml(heading)}\ndescription: ${quoteYaml(description)}\ntemplate: doc\ntableOfContents: false\nprev: false\nnext: false\nhead: ${quoteYaml(head)}\n---\n\n${body}\n`;
  writeFileSync(path.join(root, filename), page);
}

const imageMeta = (attribute, key, content) => ({ tag: 'meta', attrs: { [attribute]: key, content } });

for (const session of loadCatalog().available) {
  const { filename } = session;
  const dataImport = `import session from '../../../../content/${filename}';`;
  writePage(`${sessionSlug(session.number)}.mdx`, `Session ${session.number} · ${session.title}`, session.description,
    `import Session from '../../../components/Session.astro';\n${dataImport}\n\n<Session session={session} />`);
  for (const [index, lesson] of session.nodes.entries()) {
    const previewPath = lessonPreviewPath(lesson.id);
    const imageUrl = new URL(assetHref(base, previewPath), site).href;
    const imageAlt = `${lesson.title} — Platform Architecture Fieldwork`;
    const diagram = session.diagrams.find(({ id }) => id === lesson.diagram);
    const preview = await renderLessonPreview({ lesson, session, diagram });
    writeFileSync(path.join('public', previewPath), preview);
    writePage(`${lessonSlug(lesson.id)}.mdx`, `${lesson.id} · ${lesson.title}`, lesson.description,
      `import Lesson from '../../../components/Lesson.astro';\n${dataImport}\n\n<Lesson session={session} index={${index}} />`, [
        imageMeta('property', 'og:image', imageUrl),
        imageMeta('property', 'og:image:type', 'image/png'),
        imageMeta('property', 'og:image:width', '1200'),
        imageMeta('property', 'og:image:height', '627'),
        imageMeta('property', 'og:image:alt', imageAlt),
        imageMeta('name', 'twitter:image', imageUrl),
        imageMeta('name', 'twitter:image:alt', imageAlt),
      ]);
  }
}
