import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let manifest;

function catalog() {
  if (manifest) return manifest;
  const file = resolve('public', 'media-catalog.json');
  manifest = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : { lessons: {}, sessions: {} };
  return manifest;
}

export function getLessonLecture(id) {
  return catalog().lessons[id] ?? null;
}

export function getSessionNarration(number) {
  return catalog().sessions[String(number)] ?? null;
}
