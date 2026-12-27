import { loadCatalog } from '../src/lib/catalog.mjs';

const { topics, available, lessonIds } = loadCatalog();
const missing = topics.filter(({ id }) => !lessonIds.has(id));
const duplicates = available.flatMap(({ nodes }) => nodes).length - lessonIds.size;

console.log(`Coverage: ${topics.length - missing.length}/${topics.length} topics across ${available.length} sessions.`);
if (duplicates) console.error(`${duplicates} repeated lesson IDs.`);
for (const { id, title } of missing) console.error(`Missing ${id}: ${title}`);
if (missing.length || duplicates) process.exitCode = 1;
