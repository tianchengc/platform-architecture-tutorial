import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

export function loadCatalog(contentDir = resolve('content')) {
  const read = (file) => JSON.parse(readFileSync(resolve(contentDir, file), 'utf8'));
  const curriculum = read('curriculum.json');
  const topics = curriculum.categories.flatMap(({ groups }) => groups.flatMap(({ items }) => items));
  const available = readdirSync(contentDir)
    .filter((filename) => /^session-\d+\.json$/.test(filename))
    .map((filename) => ({ filename, ...read(filename) }))
    .sort((left, right) => left.number - right.number);
  const availableByNumber = new Map(available.map((session) => [session.number, session]));
  const lessonIds = new Set(available.flatMap(({ nodes }) => nodes.map(({ id }) => id)));
  return { curriculum, topics, available, availableByNumber, lessonIds };
}

export function hasSessionAudio(number) {
  return existsSync(resolve('public', sessionAudioPath(number)));
}

export function sessionAudioPath(number) {
  return `audio/session-${number}.m4a`;
}

let loadedCatalog;
export function getCatalog() {
  return loadedCatalog ??= loadCatalog();
}
