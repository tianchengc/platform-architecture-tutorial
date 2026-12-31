import fs from 'node:fs';
import path from 'node:path';

const curriculum = JSON.parse(fs.readFileSync('content/curriculum.json', 'utf8'));
const leaves = curriculum.categories.flatMap(({ groups }) => groups.flatMap(({ items }) => items));
const byId = new Map(leaves.map((item) => [item.id, item]));
const errors = [];
const requireCheck = (condition, problem) => { if (!condition) errors.push(problem); };
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
const textList = (value, minimum = 1) => Array.isArray(value) && value.length >= minimum && value.every(nonempty);
const distinctText = (value) => new Set(value.map((item) => item.trim().toLowerCase())).size === value.length;
const positiveNumber = (value) => Number.isFinite(value) && value > 0;
const listOfRecords = (value) => Array.isArray(value) && value.every((item) =>
  item && typeof item === 'object' && !Array.isArray(item));
const fields = (record, keys, where) => keys.forEach((key) => requireCheck(nonempty(record?.[key]), `${where} requires ${key}`));

function checkDiagram(diagram, label) {
  fields(diagram, ['title', 'alt', 'mermaid'], label);
  const steps = diagram?.steps;
  const validSteps = listOfRecords(steps);
  requireCheck(validSteps && steps.length >= 2, `${label} needs at least two steps.`);
  if (!validSteps) return;
  const highlighted = steps.some((step) => step.focusNodes !== undefined);
  for (const step of steps) {
    fields(step, ['title', 'detail'], label);
    if (highlighted) {
      requireCheck(textList(step.focusNodes) && distinctText(step.focusNodes), `${label} step "${step.title}" needs distinct focus node IDs.`);
    }
  }
}

function checkAnswerArtifacts(diagram, table, label) {
  if (diagram !== undefined) checkDiagram(diagram, `${label} diagram`);
  if (table === undefined) return;
  fields(table, ['caption'], `${label} table`);
  const { columns, rows, rowHeaders } = table ?? {};
  const validColumns = textList(columns, 2) && distinctText(columns);
  requireCheck(validColumns, `${label} table needs at least two distinct column headings.`);
  requireCheck(validColumns && Array.isArray(rows) && rows.length > 0
    && rows.every((row) => textList(row, columns.length) && row.length === columns.length),
  `${label} table needs nonempty rows matching the column count.`);
  requireCheck(rowHeaders === undefined || typeof rowHeaders === 'boolean',
    `${label} table rowHeaders must be a boolean when set.`);
}

requireCheck(curriculum.categories.length === 12 && leaves.length === 173 && byId.size === 173, 'Curriculum must have 12 categories and 173 unique leaves.');
const manifestFiles = fs.readdirSync('content').filter((file) => /^session-\d+\.json$/.test(file)).sort();
const uniqueCoverage = new Set();
const numbers = new Set();

for (const file of manifestFiles) {
  const session = JSON.parse(fs.readFileSync('content/' + file));
  if (!session || typeof session !== 'object' || Array.isArray(session)) {
    errors.push(`${file} must contain a session object.`);
    continue;
  }
  const { number, nodes, diagrams, references, quiz, flashcards, minutes, audio, teachback, lab } = session;
  const collections = { nodes, diagrams, references, quiz, flashcards, minutes,
    'audio.sections': audio?.sections, 'teachback.criteria': teachback?.criteria };
  for (const [name, entries] of Object.entries(collections)) {
    requireCheck(listOfRecords(entries), `${file} ${name} must be a list of objects.`);
  }
  if (Object.values(collections).some((entries) => !listOfRecords(entries))) continue;
  requireCheck(file === `session-${String(number).padStart(2, '0')}.json` && Number.isInteger(number) && number > 0 && !numbers.has(number), `${file} has inconsistent session numbering.`);
  numbers.add(number);
  fields(session, ['title', 'description', 'connection'], file);
  requireCheck(textList(session.objectives, 2), `${file} needs measurable objectives.`);
  requireCheck(minutes.every((part) => nonempty(part.label) && positiveNumber(part.minutes)), `${file} needs a study plan.`);
  const totalMinutes = minutes.reduce((sum, part) => sum + part.minutes, 0);
  requireCheck(totalMinutes >= 75 && totalMinutes <= 105, `${file} needs a roughly 90-minute plan.`);
  requireCheck(diagrams.length >= 2 && diagrams.length <= 4, `${file} needs 2–4 session diagrams.`);
  const diagramIds = new Set();
  for (const diagram of diagrams) {
    fields(diagram, ['id'], file);
    requireCheck(!diagramIds.has(diagram.id), `${file} diagram needs a unique ID.`);
    diagramIds.add(diagram.id);
    checkDiagram(diagram, `${file} diagram "${diagram.id}"`);
  }
  const referenceIds = new Set();
  for (const reference of references) {
    fields(reference, ['id', 'title', 'publisher', 'url', 'section', 'why'], file);
    let url;
    try { url = new URL(reference.url); } catch {}
    requireCheck(!referenceIds.has(reference.id) && url?.protocol === 'https:' && positiveNumber(reference.minutes), `${file} malformed reference ${reference.id}.`);
    requireCheck(['reading', 'video'].includes(reference.type), `${file} unknown reference type.`);
    referenceIds.add(reference.id);
  }
  const readings = references.filter(({ type }) => type === 'reading').length;
  const videos = references.filter(({ type }) => type === 'video').length;
  requireCheck(readings >= 3 && readings <= 6 && videos <= 3 && (videos || nonempty(session.resourceNote)), `${file} needs 3–6 readings and video links or an omission reason.`);

  const spine = curriculum.sessions.find((entry) => entry.number === number);
  requireCheck(nodes.length > 0 && (!spine || JSON.stringify(spine.nodes) === JSON.stringify(nodes.map(({ id }) => id))), `${file} does not match the core sequence.`);
  if ([4, 8, 12].includes(number)) requireCheck(nonempty(session.gate), `${file} is missing assessment gate criteria.`);
  for (const node of nodes) {
    requireCheck(byId.has(node.id) && !uniqueCoverage.has(node.id), `${file} has unknown or duplicate lesson ${node.id}.`);
    uniqueCoverage.add(node.id);
    fields(node, ['title', 'description', 'why', 'mechanism', 'example', 'explain', 'explainAnswer', 'diagramFocus'], node.id);
    if ([node.exercise, node.exerciseAnswer, node.exerciseDiagram, node.exerciseAnswerTable].some((value) => value !== undefined)) {
      fields(node, ['exercise', 'exerciseAnswer'], node.id);
    }
    checkAnswerArtifacts(node.exerciseDiagram, node.exerciseAnswerTable, `${node.id} worked exercise`);
    if (node.explainDiagram === 'exercise') {
      requireCheck(!!node.exerciseDiagram, `${node.id} short explanation points to a missing exercise diagram.`);
    } else if (node.explainDiagram !== 'lesson') {
      checkAnswerArtifacts(node.explainDiagram, undefined, `${node.id} short explanation`);
    }
    requireCheck(textList(node.tldr) && node.tldr.length === 3, `${node.id} needs three TL;DR sentences.`);
    requireCheck(listOfRecords(node.concepts) && node.concepts.length > 0 && node.concepts.every((entry) => nonempty(entry.term) && nonempty(entry.meaning)), `${node.id} needs concept definitions.`);
    const validTradeoffs = listOfRecords(node.tradeoffs) && node.tradeoffs.length >= 2;
    requireCheck(diagramIds.has(node.diagram) && validTradeoffs, `${node.id} needs a diagram and decision table.`);
    if (validTradeoffs) for (const choice of node.tradeoffs) fields(choice, ['option', 'benefit', 'cost', 'when'], node.id);
    fields(node.failure, ['scenario', 'decision', 'resolution'], node.id);
    if (node.failure?.answer !== undefined) fields(node.failure, ['answer'], node.id);
    const validQuestions = listOfRecords(node.questions);
    const kinds = validQuestions && node.questions.map(({ kind }) => kind).sort().join(',');
    requireCheck(kinds === 'Concept,Concept,Design,Scenario,Scenario', `${node.id} needs 2 concept, 2 scenario, and 1 design question.`);
    if (validQuestions) for (const question of node.questions) {
      fields(question, ['question', 'answer'], node.id);
      if (question.modelAnswer !== undefined) fields(question, ['modelAnswer'], node.id);
    }
    requireCheck(positiveNumber(node.readingMinutes) && textList(node.prerequisites, 0) && textList(node.checklist), `${node.id} needs timing, prerequisites and checklist.`);
    requireCheck(textList(node.references) && distinctText(node.references) && node.references.every((id) => referenceIds.has(id)), `${node.id} needs distinct valid sources.`);
    if (byId.get(node.id)?.tags.includes('A')) requireCheck(nonempty(node.exercise) || !!lab, `${node.id} needs hands-on practice.`);
  }
  requireCheck(quiz.length >= 8 && quiz.length <= 12, `${file} needs 8–12 quiz questions.`);
  for (const question of quiz) {
    requireCheck(textList(question.options, 3) && distinctText(question.options)
      && Number.isInteger(question.correct) && question.correct >= 0 && question.correct < question.options.length,
    `${file} quiz question "${question.question}" needs distinct options and one valid correct index.`);
    fields(question, ['question', 'explanation'], file);
  }
  requireCheck(flashcards?.length >= nodes.length, `${file} needs flashcards for its key points.`);
  for (const card of flashcards) fields(card, ['front', 'back'], file);
  requireCheck(positiveNumber(audio.minutes) && audio.minutes >= 12 && audio.minutes <= 15 && audio.sections.length > 0, `${file} needs a 12–15 minute script.`);
  for (const section of audio.sections) fields(section, ['title', 'text'], file);
  const words = audio.sections.map(({ text }) => text).join(' ').trim().split(/\s+/).length;
  requireCheck(words >= 1100, `${file} audio script looks too short even with recall pauses.`);
  requireCheck(nonempty(teachback.prompt) && teachback.criteria?.length === 4, `${file} needs the 3–5 minute teach-back and four criteria.`);
  fields(teachback, ['answer'], file);
  checkAnswerArtifacts(teachback.answerDiagram, teachback.answerTable, `${file} teach-back`);
  for (const criterion of teachback.criteria) fields(criterion, ['label', 'standard'], file);
  if (lab) {
    fields(lab, ['title', 'cost', 'answer'], file);
    checkAnswerArtifacts(lab.answerDiagram, lab.answerTable, `${file} lab`);
    for (const key of ['setup', 'steps', 'expected', 'breakFix', 'teardown']) {
      requireCheck(textList(lab[key]), `${file} lab needs ${key}.`);
    }
    const files = lab.files ?? [];
    requireCheck(listOfRecords(files), `${file} lab downloads must be a list of objects.`);
    if (listOfRecords(files)) for (const download of files) {
      fields(download, ['name', 'path'], file);
      const target = typeof download.path === 'string' ? download.path.replace(/^\//, '') : '';
      requireCheck(target.startsWith('labs/') && !target.includes('\\') && !target.split('/').some((part) => part === '..')
        && fs.statSync('public/' + target, { throwIfNoEntry: false })?.isFile(), `${file} lab download "${target}" is not a file inside labs.`);
    }
  }
}
requireCheck(numbers.has(1) && numbers.has(2), 'Bootstrap requires Sessions 1 and 2.');

const ignored = new Set(['.git', '.astro', 'node_modules', 'dist']);
const privateNames = /^(tracker|automation|teachbacks|morning-briefs|progress\.yaml|weak-list\.md|review-queue\.yaml|daily-log\.md|inbox\.md|run-ledger\.md|\.env(?:\..*)?)$/i;
const tokenPatterns = [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, /\bgh[pousr]_[A-Za-z0-9]{25,}\b/, /\bgithub_pat_[A-Za-z0-9_]{30,}\b/, /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/, /\bsk-(?:proj-)?[A-Za-z0-9_-]{30,}\b/];
const placeholders = /\b(?:lorem ipsum|TBD|TODO|FIXME)\b|\[(?:insert|replace this)[^\]]*\]/i;
function inspect(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignored.has(item.name)) continue;
    const filename = path.join(dir, item.name);
    requireCheck(!privateNames.test(item.name) && !item.isSymbolicLink(), `Private path or symlink in public tree: ${filename}`);
    if (item.isDirectory()) inspect(filename);
    if (item.isFile() && !['scripts/check.mjs', 'package-lock.json'].includes(filename)) {
      const body = fs.readFileSync(filename, 'utf8');
      requireCheck(!tokenPatterns.some((expression) => expression.test(body)) && !/\/Users\/[^/]+\/|[A-Z]:\\Users\\|wwwin-github\./i.test(body), `Potential private material in ${filename}`);
      if (/^content\/session-/.test(filename) || /\.mdx?$/.test(filename)) requireCheck(!placeholders.test(body), `Placeholder text in ${filename}`);
    }
  }
}
inspect('.');
if (errors.length) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
} else {
  console.log(`Template, curriculum, references metadata, placeholder and public-tree checks passed for ${numbers.size} sessions and ${uniqueCoverage.size} lessons.`);
}
