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

function mp4Boxes(data, parent = { start: 0, end: data.length }) {
  const boxes = [];
  for (let position = parent.start; position < parent.end;) {
    const name = data.toString('ascii', position + 4, position + 8);
    let size = data.readUInt32BE(position);
    let header = 8;
    if (size === 1) {
      size = Number(data.readBigUInt64BE(position + 8));
      header = 16;
    } else if (size === 0) {
      size = parent.end - position;
    }
    if (size < header || size > parent.end - position) {
      throw new Error(`Invalid MP4 container box ${name}.`);
    }
    boxes.push({ name, start: position + header, end: position + size });
    position += size;
  }
  return boxes;
}

function mediaDuration(data, header) {
  const version = data[header.start];
  if (version !== 0 && version !== 1) throw new Error('Unsupported MP4 time header.');
  const offset = header.start + (version === 1 ? 20 : 12);
  const scale = data.readUInt32BE(offset);
  const ticks = version === 1 ? Number(data.readBigUInt64BE(offset + 4)) : data.readUInt32BE(offset + 4);
  if (!scale || !ticks) throw new Error('Missing MP4 track duration.');
  return ticks / scale;
}

function verifyMedia(path, duration, video) {
  const data = readFileSync(resolve(root, path));
  const boxes = mp4Boxes(data);
  const movie = boxes.find(({ name }) => name === 'moov');
  const payload = boxes.find(({ name }) => name === 'mdat');
  if (!movie || !payload || movie.start > payload.start) {
    throw new Error(`Media is missing its streaming metadata in ${path}.`);
  }
  const tracks = new Map();
  for (const track of mp4Boxes(data, movie).filter(({ name }) => name === 'trak')) {
    const media = mp4Boxes(data, track).find(({ name }) => name === 'mdia');
    if (!media) throw new Error(`Missing MP4 track metadata in ${path}.`);
    const headers = mp4Boxes(data, media);
    const timing = headers.find(({ name }) => name === 'mdhd');
    const handler = headers.find(({ name }) => name === 'hdlr');
    if (!timing || !handler) throw new Error(`Missing MP4 track header in ${path}.`);
    const type = data.toString('ascii', handler.start + 8, handler.start + 12);
    if (tracks.has(type)) throw new Error(`Unexpected duplicate MP4 track in ${path}.`);
    tracks.set(type, mediaDuration(data, timing));
  }
  const audio = tracks.get('soun');
  if (audio === undefined || Math.abs(audio - duration) > 1) {
    throw new Error(`Incorrect audio duration in ${path}.`);
  }
  const picture = tracks.get('vide');
  if (video && (picture === undefined || Math.abs(picture - audio) > 0.2)) {
    throw new Error(`Lecture picture and narration end at different times in ${path}.`);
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
    const match = cue.match(/^(\d{2}:[0-5]\d:[0-5]\d\.\d{3}) --> (\d{2}:[0-5]\d:[0-5]\d\.\d{3})(?: line:(?:\d{1,2}|100)%)?\r?\n(\S[\s\S]*)$/);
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
    verifyMedia(lecture.video, lecture.durationSeconds, true);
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
    verifyMedia(episode.audio, episode.durationSeconds, false);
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
