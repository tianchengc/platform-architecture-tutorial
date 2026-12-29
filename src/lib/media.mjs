import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const manifestPath = resolve('public', 'media-catalog.json');
const empty = { lessons: {}, sessions: {} };
let cached;

function catalog() {
  const stat = statSync(manifestPath, { bigint: true, throwIfNoEntry: false });
  if (!stat) {
    cached = undefined;
    return empty;
  }
  // The media renderer publishes catalogs by atomically replacing the file.
  if (cached?.inode !== stat.ino || cached.modified !== stat.mtimeNs) {
    cached = { inode: stat.ino, modified: stat.mtimeNs, value: JSON.parse(readFileSync(manifestPath, 'utf8')) };
  }
  return cached.value;
}

export function getLessonLecture(id) {
  return catalog().lessons[id] ?? null;
}

export function getSessionNarration(number) {
  return catalog().sessions[String(number)] ?? null;
}
