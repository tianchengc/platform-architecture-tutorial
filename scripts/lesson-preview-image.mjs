import sharp from 'sharp';
import { diagramModel } from './media/diagram-data.mjs';
import { outlineText, textWidth, wrapText } from './media/typography.mjs';

const width = 1200;
const height = 627;
const inset = 64;
const panel = { x: inset, y: 319, width: width - inset * 2, height: 250 };
const palette = {
  paper: '#f8f5ee', panel: '#fdfaf4', ink: '#25211e', muted: '#605449', line: '#d4c7b8',
  grid: '#eae1d4', rust: '#873b20', wash: '#f4e5d8',
};
const models = new Map();
const words = (value) => String(value ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const stopWords = new Set(['the', 'and', 'to', 'for', 'from', 'an', 'in', 'of', 'is', 'on', 'then', 'with', 'by']);
const terms = (value) => new Set(words(value).filter((word) => !stopWords.has(word)));
const nodeTitle = (label) => label.split(' · ', 1)[0];
const flowGap = (count) => count > 2 ? 69 : 112;
const flowNodeWidth = (count) => (panel.width - 48 - flowGap(count) * (count - 1)) / count;

function rect(x, y, w, h, fill, stroke = 'none', radius = 0) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" rx="${radius}"/>`;
}

function line(x1, y1, x2, y2, stroke, options = '') {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" ${options}/>`;
}

function text(value, x, y, size, options = {}) {
  return outlineText(value, x, y, { size, fill: palette.ink, ...options });
}

function boundedText(value, maxWidth, { size, minSize = size, rows, maxRows }) {
  for (let current = size; current >= minSize; current--) {
    const lines = wrapText(value, maxWidth, current);
    if (lines.length <= rows) return { lines, size: current };
  }
  const lines = wrapText(value, maxWidth, minSize);
  if (maxRows && lines.length <= maxRows) return { lines, size: minSize };
  const shown = lines.slice(0, rows);
  let last = shown.at(-1);
  while (textWidth(`${last}…`, minSize) > maxWidth) last = last.slice(0, -1).trimEnd();
  shown[rows - 1] = `${last}…`;
  return { lines: shown, size: minSize };
}

function centeredText(value, x, y, maxWidth, options) {
  const { lines, size } = boundedText(value, maxWidth, options);
  const step = size * 1.18;
  return lines.map((label, index) => text(label, x, y + size * 0.32 + (index - (lines.length - 1) / 2) * step,
    size, { anchor: 'middle', fill: options.fill ?? palette.ink, bold: options.bold })).join('');
}

function lessonTitle(value) {
  const maxWidth = panel.width - 5;
  const nominal = 72;
  if (textWidth(value, nominal) <= maxWidth) return text(value, inset, 218, nominal, { bold: true });

  const parts = value.split(/\s+/);
  let best;
  for (let index = 1; index < parts.length; index++) {
    const lines = [parts.slice(0, index).join(' '), parts.slice(index).join(' ')];
    const lengths = lines.map((label) => textWidth(label, nominal));
    const longest = Math.max(...lengths);
    if (!best || longest < best.longest) best = { lines, longest };
  }
  if (best) {
    const size = Math.min(nominal, Math.floor(nominal * maxWidth / best.longest));
    if (size >= 51) return best.lines.map((label, index) => text(label, inset, 177 + index * 82, size, { bold: true })).join('');
  }
  const { lines, size } = boundedText(value, maxWidth, { size: 54, minSize: 43, rows: 2, maxRows: 3 });
  return lines.map((label, index) => text(label, inset, 166 + index * (size + 7), size, { bold: true })).join('');
}

function matches(value, vocabulary) {
  return [...terms(value)].filter((word) => vocabulary.has(word)).length;
}

function rankedPath(model, lesson, diagram) {
  const nodes = new Map(model.nodes.map((node) => [node.id, node]));
  const outgoing = new Map(model.nodes.map(({ id }) => [id, []]));
  for (const edge of model.edges) {
    if (nodes.has(edge.end)) outgoing.get(edge.start)?.push(edge);
  }
  const focus = terms(lesson.diagramFocus);
  const title = terms(lesson.title);
  const steps = (diagram.steps ?? []).map(({ focusNodes }) => new Set(focusNodes));
  let best;
  // Keep the preview legible by following at most three existing links.
  const visit = (ids, edges) => {
    const fits = ids.length < 4 || ids.every((id) =>
      wrapText(nodeTitle(nodes.get(id).label), flowNodeWidth(ids.length) - 22, 22).length <= 3);
    if (edges.length && fits) {
      const score = ids.length * 4 + Math.max(0, ...steps.map((step) => ids.filter((id) => step.has(id)).length))
        + ids.reduce((sum, id) => sum + 3 * matches(nodes.get(id).label, focus) + 2 * matches(nodes.get(id).label, title), 0)
        + edges.reduce((sum, edge) => sum + matches(edge.label, focus) - (edge.dotted ? 5 : 0), 0);
      if (!best || score > best.score) best = { score, nodes: ids.map((id) => nodes.get(id)), edges };
    }
    if (ids.length === 4) return;
    for (const edge of outgoing.get(ids.at(-1))) {
      if (!ids.includes(edge.end)) visit([...ids, edge.end], [...edges, edge]);
    }
  };
  for (const { id } of model.nodes) visit([id], []);
  return best;
}

function flowPath(model, lesson, diagram) {
  const path = rankedPath(model, lesson, diagram);
  if (!path) return '';
  const gap = flowGap(path.nodes.length);
  const nodeWidth = flowNodeWidth(path.nodes.length);
  const left = (index) => panel.x + 24 + index * (nodeWidth + gap);
  const centerY = 485;
  return path.edges.map((edge, index) => {
    const from = left(index) + nodeWidth;
    const to = left(index + 1);
    const markerStart = edge.arrowStart ? ' marker-start="url(#arrow)"' : '';
    const markerEnd = edge.arrow ? ' marker-end="url(#arrow)"' : '';
    const dash = edge.dotted ? ' stroke-dasharray="7 6"' : '';
    let connection = line(from + 5, centerY, to - 6, centerY, palette.rust, `stroke-width="3"${markerStart}${markerEnd}${dash}`);
    if (edge.label) {
      connection += centeredText(edge.label, (from + to) / 2, 411, Math.min(246, nodeWidth + gap - 20),
        { size: 20, minSize: 18, rows: 2, fill: palette.muted });
    }
    return connection;
  }).join('') + path.nodes.map((node, index) => {
    const x = left(index);
    const selected = index === 0 || index === path.nodes.length - 1;
    return rect(x, centerY - 47, nodeWidth, 94, selected ? palette.wash : palette.panel, selected ? palette.rust : palette.line, 6)
      + centeredText(nodeTitle(node.label), x + nodeWidth / 2, centerY, nodeWidth - 22,
        { size: 26, minSize: 22, rows: 2, maxRows: 3, bold: true });
  }).join('');
}

function sequencePath(model, lesson) {
  const vocabulary = terms(`${lesson.diagramFocus} ${lesson.title}`);
  const labels = new Map(model.nodes.map(({ id, label }) => [id, label]));
  const messages = model.messages.filter(({ start, end }) => labels.has(start) && labels.has(end));
  if (!messages.length) return '';
  const first = messages.reduce((best, message, index) => {
    const selection = messages.slice(index, index + 2);
    const score = selection.length * 6 + selection.reduce((sum, { label, start, end }) =>
      sum + matches(label, vocabulary) + matches(labels.get(start), vocabulary) + matches(labels.get(end), vocabulary), 0);
    return score > best.score ? { index, score } : best;
  }, { index: 0, score: 0 }).index;
  const visible = messages.slice(first, first + 2);
  const included = new Set(visible.flatMap(({ start, end }) => [start, end]));
  const actors = model.nodes.filter(({ id }) => included.has(id));
  const slot = (panel.width - 48) / actors.length;
  const positions = new Map(actors.map(({ id }, index) => [id, panel.x + 24 + slot * (index + 0.5)]));
  const laneWidth = Math.min(243, slot - 20);
  return actors.map(({ id, label }) => {
    const x = positions.get(id);
    return rect(x - laneWidth / 2, 390, laneWidth, 54, palette.wash, palette.rust, 6)
      + centeredText(nodeTitle(label), x, 417, laneWidth - 22, { size: 23, minSize: 20, rows: 2, bold: true })
      + line(x, 445, x, 552, palette.line, 'stroke-width="2" stroke-dasharray="5 5"');
  }).join('') + visible.map(({ start, end, dotted, label }, index) => {
    const from = positions.get(start);
    const to = positions.get(end);
    const y = 486 + index * 57;
    const style = `stroke-width="3" marker-end="url(#arrow)"${dotted ? ' stroke-dasharray="7 6"' : ''}`;
    const arrow = from === to
      ? `<path d="M${from} ${y - 11} h55 v11 h-55" fill="none" stroke="${palette.rust}" ${style}/>`
      : line(from, y, to, y, palette.rust, style);
    const labelWidth = Math.min(440, Math.max(265, Math.abs(to - from) + 98));
    const offset = from === to ? 83 : 0;
    const x = Math.max(panel.x + 26 + labelWidth / 2, Math.min(panel.x + panel.width - 26 - labelWidth / 2, (from + to) / 2 + offset));
    return arrow + centeredText(label, x, y - 23, labelWidth, { size: 20, minSize: 18, rows: 2, fill: palette.muted });
  }).join('');
}

export async function renderLessonPreview({ lesson, session, diagram = session?.diagrams?.find(({ id }) => id === lesson.diagram) }) {
  let graphic = '';
  if (diagram?.mermaid) {
    if (!models.has(diagram.mermaid)) models.set(diagram.mermaid, diagramModel(diagram.mermaid));
    const model = await models.get(diagram.mermaid);
    graphic = model.type === 'sequence' ? sequencePath(model, lesson) : flowPath(model, lesson, diagram);
  }
  const x = panel.x + 24;
  const diagramTitle = graphic ? boundedText(diagram.title, panel.width - 245, { size: 25, minSize: 22, rows: 1 }) : null;
  const body = graphic ? text(diagramTitle.lines[0], x, 360, diagramTitle.size, { bold: true })
    + text('Diagram excerpt', panel.x + panel.width - 24, 358, 19, { fill: palette.muted, anchor: 'end' }) + graphic
    : centeredText(lesson.description, width / 2, panel.y + panel.height / 2, panel.width - 120,
      { size: 36, minSize: 30, rows: 3, fill: palette.muted });
  const detail = session ? `Session ${session.number} · Lesson ${lesson.id}` : `Lesson ${lesson.id}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="${palette.rust}"/></marker>
      <pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="${palette.grid}"/></pattern>
    </defs>
    ${rect(0, 0, width, height, palette.paper)}
    ${rect(0, 0, width, 7, palette.rust)}
    ${text('Platform Architecture Fieldwork', inset, 75, 28, { bold: true })}
    ${text(detail, width - inset, 74, 22, { anchor: 'end', fill: palette.rust, bold: true })}
    ${line(inset, 105, width - inset, 105, palette.line, 'stroke-width="2"')}
    ${lessonTitle(lesson.title)}
    ${rect(panel.x, panel.y, panel.width, panel.height, palette.panel, palette.line, 9)}
    ${graphic ? rect(panel.x + 1, panel.y + 62, panel.width - 2, panel.height - 71, 'url(#grid)') : ''}
    ${body}
  </svg>`;
  return sharp(Buffer.from(svg)).png({ palette: true, quality: 100, effort: 7 }).toBuffer();
}
