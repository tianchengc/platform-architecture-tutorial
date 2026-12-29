import { graphlib } from 'dagre-d3-es';
import { layout } from 'dagre-d3-es/src/dagre/index.js';
import { fitText, outlineText, textWidth, wrapText } from './typography.mjs';

const color = {
  ink: '#182f3d', dark: '#102430', paper: '#f5f2e9', white: '#fffdf7',
  muted: '#526773', light: '#adc0c7', line: '#c5d0ce',
  green: '#146a60', mint: '#dceee6', orange: '#8e492b', peach: '#f4e1d2',
};

const width = 1280;
const height = 720;
const phase = {
  intro: 'Overview', mechanism: 'Mechanism', 'mechanism-detail': 'Mechanism',
  choice: 'Design decision', example: 'Worked example', prompt: 'Your turn',
  resolution: 'Diagnostic evidence', recap: 'Recall',
};
const rect = (x, y, w, h, fill, stroke = 'none', radius = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" stroke="${stroke}"/>`;
const line = (x1, y1, x2, y2, tone, stroke = 2, attributes = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${tone}" stroke-width="${stroke}" ${attributes}/>`;
const text = (value, x, y, options) => outlineText(value, x, y, { fill: color.ink, ...options });

function paragraph(value, x, y, maxWidth, options = {}) {
  const { size = 31, minSize = size, rows = 3, fill = color.ink, bold = false, anchor } = options;
  const fitted = fitText(value, maxWidth, { size, minSize, rows });
  return fitted.lines.map((line, i) =>
    text(line, x, y + i * fitted.size * 1.28, { size: fitted.size, fill, bold, anchor }),
  ).join('');
}

const words = (value) => String(value).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const excluded = new Set(['the', 'to', 'and', 'from', 'not', 'for', 'into', 'uses', 'this', 'that', 'with', 'your', 'each',
  'then', 'use', 'check', 'request', 'answer', 'first', 'example', 'service', 'result', 'traffic', 'data', 'test']);
const meaningful = (tokens) => tokens.filter((token) => token.length >= 3 && !excluded.has(token));

function relatedNodes(model, value) {
  const spoken = words(value);
  const language = ' ' + spoken.join(' ') + ' ';
  const hits = [];
  for (const node of model.nodes) {
    const parts = words(node.label);
    const specifics = meaningful(parts);
    if (parts.length && specifics.length && language.includes(' ' + parts.join(' ') + ' ')) {
      hits.push(node.id);
    } else if (specifics.filter((word) => spoken.includes(word)).length >= 2) {
      hits.push(node.id);
    }
  }
  return hits;
}

function graphLayout(nodes, edges, direction) {
  const graph = new graphlib.Graph({ directed: true, multigraph: true });
  graph.setGraph({ rankdir: direction, nodesep: 35, ranksep: 63, edgesep: 20, marginx: 12, marginy: 12 });
  for (const node of nodes) {
    const lines = wrapText(node.label, 238, 23);
    const labelWidth = Math.max(...lines.map((label) => textWidth(label, 23)));
    graph.setNode(node.id, { ...node, lines, width: Math.max(102, labelWidth + 34), height: lines.length * 30 + 23 });
  }
  const ids = new Set(nodes.map(({ id }) => id));
  edges.forEach((edge, i) => {
    if (!ids.has(edge.start) || !ids.has(edge.end)) return;
    const labelLines = wrapText(edge.label, 220, 17);
    const edgeWidth = Math.max(0, ...labelLines.map((label) => textWidth(label, 17)));
    graph.setEdge(edge.start, edge.end, { ...edge, labelLines, width: edgeWidth + 8, height: labelLines.length * 22 },
      String(i));
  });
  layout(graph);
  return graph;
}

function flowDiagram(model, active, box) {
  const { x, y, w, h } = box;
  const preferred = /^([LR])/.test(model.direction) ? 'LR' : 'TB';
  const connected = new Set(active);
  for (const { start, end } of model.edges) {
    if (active.has(start)) connected.add(end);
    if (active.has(end)) connected.add(start);
  }
  const scopes = [model.nodes, model.nodes.filter(({ id }) => connected.has(id))];
  const layouts = [];
  for (const [index, nodes] of scopes.entries()) {
    if (nodes.length < 2 || (index && nodes.length === model.nodes.length)) continue;
    for (const direction of [preferred, preferred === 'LR' ? 'TB' : 'LR']) {
      const graph = graphLayout(nodes, model.edges, direction);
      const geometry = graph.graph();
      const scale = Math.min(w / geometry.width, h / geometry.height, 1.65);
      layouts.push({ graph, geometry, scale, excerpt: index > 0 });
    }
    if (layouts.some(({ scale }) => scale >= 0.94)) break;
  }
  const best = layouts.sort((a, b) => b.scale - a.scale)[0];
  if (!best || best.scale < 0.72) return null;
  const { graph, geometry, scale, excerpt } = best;
  const left = x + (w - geometry.width * scale) / 2;
  const top = y + (h - geometry.height * scale) / 2;
  let body = '';
  for (const edgeId of graph.edges()) {
    const edge = graph.edge(edgeId);
    const focused = active.has(edge.start) && active.has(edge.end);
    const tone = focused ? color.green : color.muted;
    const arrow = `url(#${focused ? 'greenArrow' : 'arrow'})`;
    body += `<polyline points="${edge.points.map(({ x, y }) => `${x},${y}`).join(' ')}" fill="none" stroke="${tone}" stroke-width="${focused ? 3.5 : 2}" ${edge.dotted ? 'stroke-dasharray="7 5"' : ''} ${edge.arrow ? `marker-end="${arrow}"` : ''} ${edge.arrowStart ? `marker-start="${arrow}"` : ''}/>`;
    if (edge.labelLines.length && edge.x !== undefined) {
      const start = edge.y - edge.height / 2;
      body += rect(edge.x - edge.width / 2, start, edge.width, edge.height, color.paper);
      edge.labelLines.forEach((label, i) => {
        body += text(label, edge.x, start + 17 + i * 22, { anchor: 'middle', fill: color.muted, size: 17 });
      });
    }
  }
  for (const id of graph.nodes()) {
    const node = graph.node(id);
    const selected = active.has(id);
    body += rect(node.x - node.width / 2, node.y - node.height / 2, node.width, node.height,
      selected ? color.mint : color.white, selected ? color.green : color.line, 5);
    node.lines.forEach((label, i) => {
      body += text(label, node.x, node.y - (node.lines.length - 1) * 15 + 8 + i * 30, {
        anchor: 'middle', bold: selected, size: 23, fill: selected ? color.green : color.ink,
      });
    });
  }
  return { excerpt, body: `<g transform="translate(${left} ${top}) scale(${scale})">${body}</g>` };
}

function sequenceDiagram(model, active, box) {
  const { x, y, w, h } = box;
  const actorWidth = w / model.nodes.length;
  if (actorWidth < 120) return null;
  const positions = new Map(model.nodes.map(({ id }, i) => [id, x + actorWidth * (i + 0.5)]));
  const activeRows = model.messages.map(({ start, end }, index) => active.has(start) && active.has(end) ? index : -1)
    .filter((index) => index >= 0);
  const start = Math.max(0, Math.min((activeRows.at(0) ?? 0) - 1, model.messages.length - 4));
  const messages = model.messages.slice(start, start + 4);
  const stepHeight = (h - 61) / Math.max(1, messages.length);
  let body = '';
  for (const { id, label } of model.nodes) {
    const center = positions.get(id);
    const selected = active.has(id);
    body += rect(center - actorWidth / 2 + 6, y, actorWidth - 12, 55,
      selected ? color.mint : color.white, color.line, 4);
    body += paragraph(label, center, y + 22, actorWidth - 28, { size: 19, minSize: 13, rows: 2, anchor: 'middle', bold: true });
    body += line(center, y + 55, center, y + h, color.line, 2, 'stroke-dasharray="6 5"');
  }
  for (const [index, message] of messages.entries()) {
    const from = positions.get(message.start);
    const to = positions.get(message.end);
    const cy = y + 61 + (index + 0.76) * stepHeight;
    const selected = active.has(message.start) && active.has(message.end);
    const tone = selected ? color.green : color.muted;
    const attribute = `marker-end="url(#${selected ? 'greenArrow' : 'arrow'})"`;
    body += from === to
      ? `<path d="M${from} ${cy - 16} h40 v16 h-40" fill="none" stroke="${tone}" stroke-width="2" ${attribute}/>`
      : line(from, cy, to, cy, tone, 2.4, attribute + (message.dotted ? ' stroke-dasharray="7 5"' : ''));
    if (message.label) {
      const labelWidth = Math.max(260, Math.abs(from - to) + 32);
      const label = fitText(message.label, labelWidth, { size: 17, minSize: 11, rows: 2 });
      const center = Math.max(x + labelWidth / 2, Math.min(x + w - labelWidth / 2, (from + to) / 2));
      label.lines.forEach((labelLine, tier) => {
        const yLine = cy - 9 - (label.lines.length - 1 - tier) * (label.size + 3);
        const lw = textWidth(labelLine, label.size) + 12;
        body += rect(center - lw / 2, yLine - label.size + 2, lw, label.size + 3, color.paper);
        body += text(labelLine, center, yLine, { size: label.size, anchor: 'middle', fill: tone });
      });
    }
  }
  return { body, excerpt: model.messages.length > messages.length };
}

function referencePanel(model, nodes) {
  const diagram = model.type === 'sequence' ? sequenceDiagram : flowDiagram;
  const view = diagram(model, nodes, { x: 65, y: 285, w: 1150, h: 305 });
  if (!view) return null;
  return view.body + text(view.excerpt ? 'Relevant portion of the lesson diagram' : 'Lesson diagram',
    71, 620, { size: 17, fill: color.muted });
}

function storyboardPanel({ stages, active, evidence }) {
  const gap = 36;
  const span = (1140 - gap * (stages.length - 1)) / stages.length;
  let body = '';
  for (const [index, { label, detail }] of stages.entries()) {
    const left = 70 + index * (span + gap);
    const picked = index === active;
    body += rect(left, 228, span, 154, picked ? color.mint : color.white, picked ? color.green : color.line, 6);
    body += paragraph(label, left + 19, 271, span - 38, { size: 25, minSize: 20, rows: 2, bold: true });
    body += paragraph(detail, left + 19, 335, span - 38, { size: 21, minSize: 16, rows: 2, fill: color.muted });
    if (index < stages.length - 1) body += line(left + span, 304, left + span + gap - 4, 304, color.muted, 2.5, 'marker-end="url(#arrow)"');
  }
  body += rect(70, 421, 1140, 169, color.mint, 'none', 6);
  body += text('Evidence to check', 91, 462, { size: 20, bold: true, fill: color.green });
  body += paragraph(evidence, 91, 504, 1092, { size: 30, minSize: 23, rows: 3 });
  return body;
}

function choicePanel(options, active) {
  const gap = 19;
  const span = (1140 - gap * (options.length - 1)) / options.length;
  const narrow = options.length > 2;
  const needsMoreSpace = narrow && options.some(({ benefit, cost, when }) =>
    [benefit, cost, when].some((value) => wrapText(value, span - 38, 18).length > 3));
  return options.map(({ option, benefit, cost, when }, index) => {
    const left = 70 + (span + gap) * index;
    const selected = index === active;
    let body = rect(left, 209, span, needsMoreSpace ? 424 : 410, color.white, selected ? color.green : color.line, 5);
    if (selected) body += rect(left, 209, span, 6, color.green);
    body += paragraph(option, left + 19, 248, span - 38, { size: 26, minSize: 19, rows: 2, bold: true });
    for (const [i, [label, value]] of [['Benefit', benefit], ['Cost or limit', cost], ['Use when', when]].entries()) {
      const baseline = needsMoreSpace ? 305 + i * 112 : 323 + i * 99;
      body += text(label, left + 19, baseline, { size: 16, bold: true, fill: color.green });
      body += paragraph(value, left + 19, baseline + 25, span - 38, { size: needsMoreSpace ? 16 : narrow ? 18 : 20, minSize: 15, rows: narrow ? 4 : 3 });
    }
    return body;
  }).join('');
}

function promptPanel(scene, beat) {
  let body = rect(70, 219, 1140, 179, color.white, color.line, 6);
  body += text('What you observe', 94, 258, { size: 20, fill: color.muted, bold: true });
  body += paragraph(scene.items[0], 94, 302, 1089, { size: 30, minSize: 20, rows: 3 });
  if (!beat.prompt) return body;
  body += rect(70, 428, 1140, 172, color.peach, 'none', 6);
  body += text('Pause and choose', 94, 467, { size: 20, fill: color.orange, bold: true });
  body += paragraph(scene.items[1], 94, 515, 1089, { size: 30, minSize: 20, rows: 3 });
  return body;
}

function recallPanel(scene) {
  let body = rect(70, 221, 1140, 193, color.mint, 'none', 6);
  body += text('Explain it in your own words', 94, 262, { size: 20, fill: color.green, bold: true });
  body += paragraph(scene.items[1] ?? scene.items[0], 94, 308, 1088, { size: 33, minSize: 24, rows: 3 });
  if (scene.items[2] && scene.items[2] !== scene.items[1]) {
    body += rect(70, 441, 1140, 130, color.white, color.line, 6);
    body += text('Include this in your answer', 94, 479, { size: 19, fill: color.muted, bold: true });
    body += paragraph(scene.items[2], 94, 525, 1088, { size: 28, minSize: 20, rows: 2 });
  }
  return body;
}

function spokenPanel(scene, beat, model, diagram) {
  const mechanism = scene.type.startsWith('mechanism');
  const intro = scene.type === 'intro';
  const useDiagram = intro || mechanism || scene.type === 'example' || scene.type === 'resolution';
  const matched = relatedNodes(model, beat.text);
  const explicit = diagram.steps[beat.focusStep]?.focusNodes ?? [];
  const nodes = new Set(explicit.length ? explicit : matched);
  const graph = useDiagram && (intro || mechanism || nodes.size > 0) ? referencePanel(model, nodes) : null;
  if (graph) {
    return rect(70, 176, 1140, 111, color.white, color.line, 6)
      + paragraph(beat.text, 90, 211, 1100, { size: 25, minSize: 16, rows: 3 })
      + graph;
  }
  const label = scene.type === 'intro' ? 'What to look for' : phase[scene.type];
  const tone = scene.type === 'resolution' ? color.mint : color.white;
  return rect(70, 227, 1140, 340, tone, color.line, 6)
    + text(label, 98, 279, { size: 20, bold: true, fill: color.green })
    + paragraph(beat.text, 98, 342, 1084, { size: 38, minSize: 22, rows: 5 });
}

export function renderFrame(job, scene, index, diagram, model, beat, options) {
  const chapter = beat.storyboard?.title ?? (scene.type === 'intro' ? job.title : scene.title);
  const heading = `SESSION ${String(job.number).padStart(2, '0')}  ·  ${phase[scene.type].toUpperCase()}`;
  const progress = 1120 * (index + 1) / job.scenes.length;
  const arrow = (id, fill) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="${fill}"/></marker>`;
  let body = rect(0, 0, width, height, color.paper);
  body += rect(0, 0, width, 162, color.dark);
  body += text(heading, 69, 46, { size: 17, bold: true, fill: color.light });
  body += paragraph(chapter, 69, 100, 1142, { size: 42, minSize: 30, rows: 2, bold: true, fill: color.white });
  if (beat.storyboard) body += storyboardPanel(beat.storyboard);
  else if (scene.type === 'choice') body += choicePanel(options, beat.choice);
  else if (scene.type === 'prompt') body += promptPanel(scene, beat);
  else if (scene.type === 'recap') body += recallPanel(scene);
  else body += spokenPanel(scene, beat, model, diagram);
  body += line(70, 679, 1190, 679, color.line, 3);
  body += line(70, 679, 70 + progress, 679, color.green, 3);
  body += text(`${index + 1}/${job.scenes.length}`, 1230, 684, { size: 15, fill: color.muted, anchor: 'end' });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${arrow('arrow', color.muted)}${arrow('greenArrow', color.green)}</defs>${body}</svg>`;
}
