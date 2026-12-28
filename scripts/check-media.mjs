import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadCatalog } from '../src/lib/catalog.mjs';
import { createMediaPlan } from './media/plan.mjs';

const root = resolve('public');
const catalog = loadCatalog();
const { available, lessonIds } = catalog;
const { sourceFingerprints } = await createMediaPlan(catalog);
const required = process.env.TUTORIAL_REQUIRE_MEDIA === '1';
const source = readFileSync(resolve(root, 'media-catalog.json'), 'utf8');
const { schema, lessons, sessions } = JSON.parse(source);
const errors = [];

if (schema !== 1) errors.push('Unsupported media catalog schema.');

function checkKeys(group, entries, expected) {
  for (const name of Object.keys(entries)) {
    if (!expected.has(name)) errors.push(`Unknown ${group} ${name} in the media catalog.`);
  }
  if (required) {
    for (const name of expected) {
      if (!entries[name]) errors.push(`Missing media for ${group} ${name}.`);
    }
  }
}

function asset(actual, expected) {
  if (actual !== expected) throw new Error(`Expected path ${expected} in the media catalog.`);
  const info = statSync(resolve(root, expected));
  if (!info.isFile() || info.size === 0) throw new Error(`Empty or invalid media file at ${expected}.`);
}

function verifySource(entry, slug) {
  if (entry.sourceFingerprint !== sourceFingerprints[slug]) {
    throw new Error('Regenerate this media from the current lesson and diagram.');
  }
}

function seconds(value) {
  const [hours, minutes, rest] = value.split(':').map(Number);
  return hours * 3600 + minutes * 60 + rest;
}

function verifyCaptions(path, duration) {
  const [header, ...cues] = readFileSync(resolve(root, path), 'utf8').trim().split(/\r?\n\r?\n/);
  if (header !== 'WEBVTT' || !cues.length) throw new Error(`Invalid caption file ${path}.`);
  let lastEnd = 0;
  for (const cue of cues) {
    const match = cue.match(/^(\d{2}:[0-5]\d:[0-5]\d\.\d{3}) --> (\d{2}:[0-5]\d:[0-5]\d\.\d{3})\r?\n(\S[\s\S]*)$/);
    if (!match) throw new Error(`Malformed caption cue in ${path}.`);
    const start = seconds(match[1]);
    const end = seconds(match[2]);
    if (start < lastEnd || end <= start || end > duration + 1) {
      throw new Error(`Caption timestamp outside the lecture timeline in ${path}.`);
    }
    lastEnd = end;
  }
  if (lastEnd < duration - 12) throw new Error(`Captions end before the narration in ${path}.`);
}

function verifyTranscript(entry, episode) {
  if (!Number.isInteger(entry.durationSeconds) || entry.durationSeconds <= 0 || entry.transcript.length < 5) {
    throw new Error('Missing duration or transcript chapters.');
  }
  let last = -1;
  const speakers = new Set();
  for (const part of entry.transcript) {
    if (!part.text?.trim() || (!episode && !part.title?.trim())) {
      throw new Error('An empty passage or chapter heading appears in the transcript.');
    }
    if (part.time !== undefined) {
      if (!Number.isFinite(part.time) || part.time < 0 || part.time < last || part.time >= entry.durationSeconds) {
        throw new Error('A transcript chapter starts outside the playback timeline.');
      }
      last = part.time;
    }
    if (episode) speakers.add(part.speaker);
  }
  if (episode && (speakers.size !== 2 || !speakers.has('Maya') || !speakers.has('Rowan'))) {
    throw new Error('The episode transcript must contain both presenters.');
  }
}

checkKeys('lesson', lessons, lessonIds);
checkKeys('session', sessions, new Set(available.map(({ number }) => String(number))));
for (const [id, lecture] of Object.entries(lessons)) {
  try {
    const slug = id.replaceAll('.', '-');
    const stem = `lectures/${slug}`;
    verifySource(lecture, slug);
    asset(lecture.video, stem + '.mp4');
    asset(lecture.poster, stem + '.jpg');
    asset(lecture.captions, stem + '.vtt');
    verifyTranscript(lecture, false);
    verifyCaptions(lecture.captions, lecture.durationSeconds);
  } catch (error) {
    errors.push(`Lecture ${id}: ${error.message}`);
  }
}
for (const [number, episode] of Object.entries(sessions)) {
  try {
    verifySource(episode, `session-${number}`);
    asset(episode.audio, `audio/session-${number}.m4a`);
    verifyTranscript(episode, true);
  } catch (error) {
    errors.push(`Session ${number}: ${error.message}`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Verified media, transcripts and captions for ${Object.keys(lessons).length}/${lessonIds.size} lectures and ${Object.keys(sessions).length}/${available.length} episodes.`);
}
