import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadCatalog } from '../../src/lib/catalog.mjs';
import { decisionPrompt } from '../../src/lib/learning-decision.mjs';

const cleaner = (value) => value.replace(/[\x60*]/g, '').replace(/\s+/g, ' ').trim();
const sentenceCount = (value) => value.match(/(?<=[.!?])\s+(?=[A-Z“])/) ? value.split(/(?<=[.!?])\s+(?=[A-Z“])/).length : 1;
const paragraphs = (value) => value.split(/\n+/).map(cleaner).filter(Boolean);
const titleFromChapter = (title) => title.replace(/^\d{1,2}:\d{2}\s*[·—–-]\s*/, '');
const cue = (speaker, text, pause = 0.35) => ({ speaker, text: cleaner(text), pause });
const explain = (text, pause) => cue('Rowan', text, pause);
const ask = (text, pause) => cue('Maya', text, pause);
const idToFile = (id) => id.replaceAll('.', '-');
const sentence = (value) => /[.!?]$/.test(value) ? value : value + '.';
const spokenChoice = ({ option, benefit, cost, when }) =>
  `${sentence(option)} ${sentence(benefit)} Here's the trade-off. ${sentence(cost)} When does it fit? ${sentence(when)}`;

function splitMechanism(mechanism) {
  const sentences = cleaner(mechanism).split(/(?<=[.!?])\s+(?=[A-Z“])/).filter(Boolean);
  if (sentences.length <= 2) return [sentences.join(' ')];
  const chunks = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && (current.length + sentence.length > 545 || sentenceCount(current) >= 4)) {
      chunks.push(current);
      current = '';
    }
    current = current ? `${current} ${sentence}` : sentence;
  }
  if (current) chunks.push(current);
  return chunks;
}

function lecture(session, node) {
  const diagram = session.diagrams.find((candidate) => candidate.id === node.diagram);
  if (!diagram) throw new Error(`No diagram for ${node.id}`);
  const scenario = node.failure.scenario;
  const exerciseQuestion = node.questions[3] ?? node.questions[0];
  const concept = node.concepts[0];
  const ownCase = node.example;
  const wrapUp = [node.tldr[0], node.explain, node.checklist[1]].filter(Boolean);
  const check = node.questions[4];
  const { question: pausedQuestion, action } = decisionPrompt(node.failure.decision);
  const mechanics = splitMechanism(node.mechanism);
  let reviewedSteps = diagram.steps.filter((step) =>
    step.title.toLowerCase().split(/\W+/).some((word) => word.length > 5 && node.diagramFocus.toLowerCase().includes(word))
  );
  if (!reviewedSteps.length) reviewedSteps = diagram.steps;
  return {
    kind: 'lecture', id: node.id, slug: idToFile(node.id), number: session.number, title: node.title,
    diagramKey: `${session.number}:${diagram.id}`, focus: node.diagramFocus,
    scenes: [
      { type: 'intro', title: node.title, deck: node.description, items: node.tldr.slice(0, 2),
        cues: [ask(node.description), explain(node.why), ...(concept ? [explain(`${concept.term}. ${concept.meaning}`)] : [])] },
      ...mechanics.map((text, index) => {
        const step = reviewedSteps[index];
        return {
          type: step ? 'mechanism' : 'mechanism-detail',
          title: index === 0 ? 'Follow the mechanism' : step ? 'Walk the next boundary' : 'Apply the mechanism',
          ...(step ? { diagramStep: diagram.steps.indexOf(step) } : {}),
          items: [text],
          cues: [explain(text)],
        };
      }),
      { type: 'choice', title: 'Compare your options', choices: node.tradeoffs.slice(0, 2),
        cues: [ask(check.question), ...node.tradeoffs.slice(0, 2).map((choice) => explain(spokenChoice(choice)))] },
      { type: 'example', title: 'Work through the example', items: [ownCase],
        cues: [explain(ownCase, 0.55)] },
      { type: 'prompt', title: 'Make the next call', items: [scenario, pausedQuestion],
        cues: [ask(scenario), ask(pausedQuestion, 4.5)] },
      { type: 'resolution', title: 'Check your reasoning', items: [node.failure.resolution],
        cues: [...(action ? [explain(action)] : []), explain(node.failure.resolution),
          ...(exerciseQuestion.answer === node.failure.resolution ? [] : [ask(exerciseQuestion.question), explain(exerciseQuestion.answer)])] },
      { type: 'recap', title: 'Explain it from memory', items: wrapUp,
        cues: [explain(node.tldr[0]), ask(node.explain, 5.0)] },
    ],
  };
}

function readChapter(section) {
  const parts = section.text.split(/\[(?:pause|silence)(?: for)?\s+(\d{1,2})\s+seconds?\.?\]/gi);
  return parts.flatMap((part, index) => {
    if (index % 2 === 1) return [];
    const delay = parts[index + 1] ? Number(parts[index + 1]) : 0.38;
    return paragraphs(part).map((line, paragraphIndex, all) => {
      const spoken = line.replace(/\bpause for (?:a few|\d{1,2}|five|ten|fifteen|twenty|thirty|forty|sixty) seconds?\b/gi,
        (prompt) => prompt[0] === 'P' ? 'Pause playback' : 'pause playback');
      return explain(spoken, paragraphIndex === all.length - 1 ? delay : 0.48);
    });
  });
}

function episode(session, guide, handoffs) {
  if (!guide) throw new Error(`Missing editorial outline for session ${session.number}`);
  if (handoffs?.length !== session.audio.sections.length || handoffs.some((value) => !value?.trim())) {
    throw new Error(`Session ${session.number} needs a presenter handoff for each audio chapter.`);
  }
  const courseCues = session.nodes
    .filter((node) => node.questions.some((question) => question.kind === 'Scenario'))
    .map((node) => node.questions.find((question) => question.kind === 'Scenario'));
  const chapter = (title, cues) => ({ type: 'audio', title, cues });
  const turns = session.audio.sections.map((section, index) => {
    const lines = readChapter(section);
    const prompt = courseCues[Math.floor(index * courseCues.length / session.audio.sections.length)];
    const divergence = index % 3 === 1 && prompt;
    const middle = Math.max(1, Math.floor(lines.length / 2));
    const { question, answer } = prompt ?? {};
    const interlude = divergence ? [ask(question, 0.45), explain(answer, 0.30)] : [];
    return chapter(titleFromChapter(section.title), [ask(handoffs[index], 0.45),
      ...lines.slice(0, middle), ...interlude, ...lines.slice(middle)]);
  });
  return {
    kind:'episode', id:String(session.number), slug:`session-${session.number}`,
    number:session.number, title:session.title,
    scenes:[
      chapter('The question for this episode', [ask(guide.hook), explain(session.connection), ask(guide.challenge, 0.50), explain(guide.answer, 0.68)]),
      ...turns,
      chapter('Try the teach-back', [ask(session.teachback.prompt, 11), explain('Use your diagram and name the observation that would change your decision.')]),
    ],
  };
}

const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export async function createMediaPlan(catalog = loadCatalog()) {
  const [editorial, chapterLead] = await Promise.all(['episodes.json', 'episode-chapters.json']
    .map(async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'))));
  const diagrams = {};
  const lectureOptions = {};
  const jobs = [];
  for (const session of catalog.available) {
    for (const diagram of session.diagrams) diagrams[`${session.number}:${diagram.id}`] = diagram;
    for (const node of session.nodes) lectureOptions[idToFile(node.id)] = node.tradeoffs;
    jobs.push(episode(session, editorial[session.number], chapterLead[session.number]),
      ...session.nodes.map((node) => lecture(session, node)));
  }
  if (jobs.filter((job) => job.kind === 'lecture').length !== catalog.lessonIds.size) {
    throw new Error('The media plan does not cover the curriculum.');
  }
  const fingerprints = Object.fromEntries(jobs.map((job) => [job.slug, digest(job)]));
  const sourceFingerprints = Object.fromEntries(jobs.map((job) => [
    job.slug, digest(job.kind === 'lecture'
      ? [fingerprints[job.slug], diagrams[job.diagramKey], lectureOptions[job.slug]]
      : [fingerprints[job.slug], null]),
  ]));
  return { schema: 2, diagrams, jobs, fingerprints, sourceFingerprints, lectureOptions };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const output = process.argv[2];
  if (!output) throw new Error('Usage: node scripts/media/plan.mjs <plan.json>');
  const plan = await createMediaPlan();
  await writeFile(resolve(output), JSON.stringify(plan, null, 2) + '\n');
  const lectures = plan.jobs.filter((job) => job.kind === 'lecture').length;
  console.log(`Planned ${lectures} lectures and ${plan.jobs.length - lectures} two-host episodes.`);
}
