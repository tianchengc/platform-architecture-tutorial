import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { diagramModel } from './diagram-data.mjs';
import { lectureCaptions } from './captions.mjs';
import { renderFrame } from './visuals.mjs';
import { sceneFrames } from './visual-timeline.mjs';
import { estateRolesFrames } from './estate-roles.mjs';
import { hubSpokeFrames } from './hub-spoke-storyboard.mjs';
import { azureDepthFrames } from './azure-depth-storyboard.mjs';
import { priorityFocus, priorityStoryboard } from './priority-focus.mjs';

const { values: args } = parseArgs({
  options: {
    plan: { type: 'string' }, work: { type: 'string' }, ffmpeg: { type: 'string' },
    only: { type: 'string', multiple: true }, kind: { type: 'string' },
    workers: { type: 'string', default: '2' }, ready: { type: 'boolean' },
    preview: { type: 'boolean' }, once: { type: 'boolean' },
  },
});
if (!args.plan || !args.work || !args.ffmpeg) {
  throw new Error('Usage: node scripts/media/render.mjs --plan <json> --work <dir> --ffmpeg <path>');
}
const work = resolve(args.work);
const encoder = resolve(args.ffmpeg);
await access(encoder, constants.X_OK);
const plan = JSON.parse(await readFile(args.plan, 'utf8'));
if (plan.schema !== 2 || !plan.sourceFingerprints || !plan.lectureOptions) throw new Error('Regenerate the media plan with scripts/media/plan.mjs.');
const publicDir = args.preview ? join(work, 'preview') : resolve('public');
const encoded = join(work, args.preview ? 'preview-index' : 'encoded');
const jobs = plan.jobs.filter((job) => (!args.only || args.only.includes(job.slug)) &&
  (!args.kind || args.kind === job.kind));
const workers = Number(args.workers);
if (!jobs.length || !Number.isInteger(workers) || workers < 1 || workers > 8) {
  throw new Error('Select at least one media job and between one and eight encoding workers.');
}
await mkdir(encoded, { recursive: true });
await mkdir(join(publicDir, 'lectures'), { recursive: true });
await mkdir(join(publicDir, 'audio'), { recursive: true });

const exists = (file) => stat(file).then((info) => info.isFile(), () => false);
const readJSON = async (file) => JSON.parse(await readFile(file, 'utf8'));
const writeJSON = (file, value) => writeFile(file, JSON.stringify(value) + '\n');
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
// An encoder or drawing change invalidates lecture frames without resynthesizing speech.
const lectureDesign = createHash('sha256');
for (const name of ['typography.mjs', 'diagram-data.mjs', 'captions.mjs', 'visuals.mjs', 'visual-timeline.mjs', 'estate-roles.mjs', 'hub-spoke-storyboard.mjs', 'azure-depth-storyboard.mjs', 'priority-focus.mjs']) {
  lectureDesign.update(await readFile(new URL(name, import.meta.url)));
}
const lectureDesignSignature = lectureDesign.digest('hex');
const renderVersion = (job) => job.kind === 'lecture' ? 8 : 7;
const diagramCache = new Map();

function run(command, options) {
  return new Promise((success, failure) => {
    const child = spawn(command, options, { stdio: ['ignore', 'ignore', 'pipe'] });
    let errors = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-32000); });
    child.on('error', failure);
    child.on('close', (code, signal) => code === 0
      ? success()
      : failure(new Error(`FFmpeg failed (${code ?? signal}): ${errors.trim()}`)));
  });
}

function storyboardForScene(job, scene, index) {
  if (job.id === '3.5.1') return estateRolesFrames(scene, index);
  if (job.id === '4.2.2') return hubSpokeFrames(scene, index);
  const azure = azureDepthFrames(job.id, scene, index);
  return azure.length ? azure : priorityStoryboard(job.id, scene, index);
}

function presentationTranscript(job, time, tempo) {
  return job.scenes.flatMap((scene, index) => {
    const start = time.scenes[index].start / tempo;
    if (job.kind === 'lecture') {
      const title = storyboardForScene(job, scene, index)[0]?.title ?? scene.title;
      return [{ title, time: start, text: scene.cues.map((cue) => cue.text).join(' ') }];
    }
    return scene.cues.map((cue, cueIndex) => ({
      ...(cueIndex === 0 ? { title: scene.title, time: start } : {}),
      speaker: cue.speaker, text: cue.text,
    }));
  });
}

function getDiagram(key) {
  if (!diagramCache.has(key)) diagramCache.set(key, diagramModel(plan.diagrams[key].mermaid));
  return diagramCache.get(key);
}

function encoderArgs() {
  return ['-v', 'error', '-nostdin', '-y'];
}

function validPaths(entry) {
  const paths = entry.kind === 'lecture'
    ? [entry.video, entry.poster, entry.captions]
    : [entry.audio];
  return Promise.all(paths.map((path) => exists(join(publicDir, path))))
    .then((values) => values.every(Boolean));
}

async function publishFile(source, relative) {
  const destination = join(publicDir, relative);
  // The scratch drive may be a separate volume from the checkout.
  const temporary = destination + '.rendering';
  await copyFile(source, temporary);
  await rename(temporary, destination);
}

const availableTime = (job) => join(work, 'speech', job.slug, 'timeline.json');
const matchingSpeech = async (job) => {
  const timeline = availableTime(job);
  if (!await exists(timeline)) return null;
  const info = await readJSON(timeline);
  if (info.fingerprint !== plan.fingerprints[job.slug]) return null;
  if (!/^voice-[a-f0-9]{64}\.wav$/.test(info.audio) || info.scenes.length !== job.scenes.length ||
      !Number.isFinite(info.duration) || info.duration < 30) {
    throw new Error(`Speech data for ${job.slug} does not match the media plan.`);
  }
  return info;
};

async function render(job, info) {
  const speech = join(work, 'speech', job.slug);
  const staging = join(work, 'assets', job.slug);
  const version = renderVersion(job);
  const signature = createHash('sha256').update(JSON.stringify([version, info.signature, job,
    plan.sourceFingerprints[job.slug], job.kind === 'lecture' ? lectureDesignSignature : null])).digest('hex');
  const receipt = join(encoded, job.slug + '.json');
  if (await exists(receipt)) {
    const prior = await readJSON(receipt);
    if (prior.signature === signature && await validPaths(prior)) return prior;
  }
  await mkdir(staging, { recursive: true });
  const voice = join(speech, info.audio);
  const tempo = job.kind === 'episode'
    ? Math.max(1, info.duration / 885)
    : 1.0;
  const durationSeconds = info.duration / tempo;
  const transcript = presentationTranscript(job, info, tempo);
  const entry = { kind: job.kind, id: job.id, version, fingerprint: info.fingerprint,
    signature, sourceFingerprint: plan.sourceFingerprints[job.slug],
    durationSeconds: Math.round(durationSeconds), transcript };
  if (job.kind === 'episode') {
    const target = join(staging, 'episode.m4a');
    await run(encoder, [
      ...encoderArgs(), '-i', voice, '-af', `atempo=${tempo.toFixed(6)},alimiter=limit=0.86`,
      '-c:a', 'aac', '-b:a', '48k', '-ar', '24000', '-movflags', '+faststart', target,
    ]);
    entry.audio = `audio/${job.slug}.m4a`;
    await publishFile(target, entry.audio);
  } else {
    const frames = [];
    const sourceDiagram = plan.diagrams[job.diagramKey];
    const model = await getDiagram(job.diagramKey);
    for (const [index, scene] of job.scenes.entries()) {
      const storyboard = storyboardForScene(job, scene, index);
      for (const beat of sceneFrames(scene, info.scenes[index], storyboard)) {
        const image = join(staging, `frame-${String(frames.length + 1).padStart(3, '0')}.png`);
        if (frames.at(-1)?.start >= beat.start) {
          throw new Error(`Out-of-order visual cue in ${job.slug} scene ${index + 1}.`);
        }
        try {
          const focusStep = beat.text ? priorityFocus(job.id, index, beat.text) : null;
          const svg = renderFrame(job, scene, index, sourceDiagram, model, { ...beat, focusStep }, plan.lectureOptions[job.slug]);
          await sharp(Buffer.from(svg)).png().toFile(image);
        } catch (error) {
          throw new Error(`Could not render ${job.slug} scene ${index + 1} at ${beat.start.toFixed(1)}s: ${error.message}`, { cause: error });
        }
        frames.push({ image, start: beat.start });
      }
    }
    await sharp(frames[0].image).resize(960, 540).jpeg({ quality: 86 }).toFile(join(staging, 'poster.jpg'));
    const quoteFrame = (file) => `file '${file.replaceAll("'", "'\\''")}'\n`;
    const sequence = frames.map(({ image, start }, index) =>
      quoteFrame(image) + `duration ${((frames[index + 1]?.start ?? info.duration) - start).toFixed(4)}\n`,
    ).join('') + quoteFrame(frames.at(-1).image);
    const frameList = join(staging, 'frames.txt');
    await writeFile(frameList, sequence);
    const video = join(staging, 'lecture.mp4');
    await run(encoder, [
      ...encoderArgs(), '-f', 'concat', '-safe', '0', '-i', frameList, '-i', voice,
      '-map', '0:v', '-map', '1:a', '-t', durationSeconds.toFixed(3),
      '-vf', 'fps=8:start_time=0,tpad=stop_mode=clone:stop=-1',
      '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-crf', '25',
      '-pix_fmt', 'yuv420p', '-tune', 'stillimage', '-g', '240',
      '-c:a', 'aac', '-b:a', '38k', '-ar', '24000', '-movflags', '+faststart', video,
    ]);
    const captionsFile = join(staging, 'captions.vtt');
    await writeFile(captionsFile, lectureCaptions(info.scenes));
    entry.video = `lectures/${job.slug}.mp4`;
    entry.poster = `lectures/${job.slug}.jpg`;
    entry.captions = `lectures/${job.slug}.vtt`;
    await publishFile(video, entry.video);
    await publishFile(captionsFile, entry.captions);
    await publishFile(join(staging, 'poster.jpg'), entry.poster);
  }
  await writeJSON(receipt, entry);
  return entry;
}

async function writeCatalog() {
  const catalog = join(publicDir, 'media-catalog.json');
  const existing = await exists(catalog) ? await readJSON(catalog) : { schema: 1, lessons: {}, sessions: {} };
  const records = { schema: 1, lessons: {}, sessions: {} };
  for (const job of plan.jobs) {
    const receipt = join(encoded, job.slug + '.json');
    const { kind, id, slug } = job;
    const group = kind === 'lecture' ? 'lessons' : 'sessions';
    const previous = existing[group][id];
    if (previous && await validPaths({ kind, ...previous })) records[group][id] = previous;
    if (!await exists(receipt)) continue;
    const {
      kind: builtKind, id: builtId, version: builtWith, fingerprint, signature, ...entry
    } = await readJSON(receipt);
    if (builtKind === kind && builtId === id && builtWith === renderVersion(job) &&
        fingerprint === plan.fingerprints[slug] && entry.sourceFingerprint === plan.sourceFingerprints[slug] &&
        await validPaths({ kind, ...entry })) records[group][id] = entry;
  }
  await writeJSON(catalog + '.building', records);
  await rename(catalog + '.building', catalog);
  return [Object.keys(records.lessons).length, Object.keys(records.sessions).length];
}

const remaining = new Map(jobs.map((job) => [job.slug, job]));
let latest = await writeCatalog();
while (remaining.size) {
  const batch = [];
  for (const job of remaining.values()) {
    const speech = await matchingSpeech(job);
    if (speech) batch.push({ job, speech });
    if (batch.length === workers) break;
  }
  if (!batch.length) {
    if (args.ready || args.once) break;
    await wait(3500);
    continue;
  }
  await Promise.all(batch.map(async ({ job, speech }) => {
    const result = await render(job, speech);
    remaining.delete(job.slug);
    console.log(`${job.slug}: ${result.durationSeconds}s`);
  }));
  latest = await writeCatalog();
}
const expectedLectures = plan.jobs.filter(({ kind }) => kind === 'lecture').length;
console.log(`Media catalog: ${latest[0]}/${expectedLectures} lectures and ${latest[1]}/${plan.jobs.length - expectedLectures} episodes.`);
