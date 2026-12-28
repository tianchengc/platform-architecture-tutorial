import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { diagramModel } from './diagram-data.mjs';
import { renderFrame } from './visuals.mjs';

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
if (plan.schema !== 2 || !plan.sourceFingerprints) throw new Error('Regenerate the media plan with scripts/media/plan.mjs.');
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
const version = 7;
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

function formatTime(seconds) {
  const ms = Math.round(seconds * 1000);
  const integral = Math.floor(ms / 1000);
  const hours = Math.floor(integral / 3600);
  const minutes = Math.floor(integral / 60) % 60;
  const whole = integral % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}

function vttText(value) {
  return value.replace(/[<>&]/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[char])
    .replace(/-->/g, '→').replace(/\r?\n/g, ' ');
}

function presentationTranscript(job, time, tempo) {
  return job.scenes.flatMap((scene, index) => {
    const start = time.scenes[index].start / tempo;
    if (job.kind === 'lecture') {
      return [{ title: scene.title, time: start, text: scene.cues.map((cue) => cue.text).join(' ') }];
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
  const signature = createHash('sha256').update(JSON.stringify([version, info.signature, job,
    job.kind === 'lecture' ? plan.diagrams[job.diagramKey] : null])).digest('hex');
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
    const frameNames = [];
    const sourceDiagram = plan.diagrams[job.diagramKey];
    const model = await getDiagram(job.diagramKey);
    for (const [index, scene] of job.scenes.entries()) {
      const image = join(staging, `frame-${String(index + 1).padStart(2, '0')}.png`);
      const svg = renderFrame(job, scene, index, sourceDiagram, model);
      await sharp(Buffer.from(svg)).png().toFile(image);
      frameNames.push(image);
    }
    await sharp(frameNames[0]).resize(960, 540).jpeg({ quality: 85 }).toFile(join(staging, 'poster.jpg'));
    const sequence = info.scenes.map((scene, index) =>
      `file '${frameNames[index].replaceAll("'", "'\\''")}'\nduration ${(scene.end - scene.start).toFixed(4)}\n`
    ).join('') + `file '${frameNames.at(-1).replaceAll("'", "'\\''")}'\n`;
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
    let previousSpeaker;
    const captions = info.scenes.flatMap((scene) => scene.captions).map((caption) => {
      const switched = previousSpeaker !== caption.speaker;
      previousSpeaker = caption.speaker;
      const prefix = switched ? `${caption.speaker}: ` : '';
      return `${formatTime(caption.start)} --> ${formatTime(caption.end)}\n<v ${caption.speaker}>${vttText(prefix + caption.text)}</v>\n`;
    }).join('\n');
    const captionsFile = join(staging, 'captions.vtt');
    await writeFile(captionsFile, 'WEBVTT\n\n' + captions);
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
  const records = { schema: 1, lessons: {}, sessions: {} };
  for (const job of plan.jobs) {
    const receipt = join(encoded, job.slug + '.json');
    if (!await exists(receipt)) continue;
    const { kind, id, version: builtWith, fingerprint, signature, ...entry } = await readJSON(receipt);
    if (builtWith === version && fingerprint === plan.fingerprints[job.slug] &&
        entry.sourceFingerprint === plan.sourceFingerprints[job.slug] &&
        await validPaths({ kind, ...entry })) {
      records[kind === 'lecture' ? 'lessons' : 'sessions'][id] = entry;
    }
  }
  const catalog = join(publicDir, 'media-catalog.json');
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
console.log(`Media catalog: ${latest[0]}/173 lectures and ${latest[1]}/30 episodes.`);
