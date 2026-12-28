import { graphlib } from 'dagre-d3-es';
import { layout } from 'dagre-d3-es/src/dagre/index.js';

const PALETTE = {
  backdrop: '#102432', paper: '#f5f0e7', white: '#fffaf2', ink: '#162d3a',
  neutral: '#aac1c8', lightLine: '#d1d9d7', shadow: '#143546', blue: '#447e9d',
  bright: '#edb372', deep: '#8a4e29', danger: '#a04429', green: '#10736a',
};
const font = 'Arial, Helvetica, sans-serif';

export const escapeXML = (value) => String(value ?? '').replace(/[<>&"']/g, (char) => ({
  '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;',
})[char]);
const clean = (text) => String(text).trim().replace(/\s+/g, ' ');
const abbrev = (text, limit) => {
  const value = clean(text);
  if (value.length <= limit) return value;
  const safeEnd = value.lastIndexOf(' ', limit - 1);
  return value.slice(0, safeEnd > limit / 2 ? safeEnd : limit - 1) + '…';
};
const rect = (x, y, w, h, fill, stroke = 'none', radius = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" stroke="${stroke}"/>`;
const line = (x1, y1, x2, y2, color, width = 1, extra = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" ${extra}/>`;

function wrap(value, max, numberOfLines = Infinity) {
  const lines = [];
  for (const paragraph of String(value).split(/\n/)) {
    let running = '';
    for (let word of clean(paragraph).split(' ')) {
      if (running && running.length + word.length + 1 > max) {
        lines.push(running);
        running = '';
      }
      while (word.length > max) {
        lines.push(word.slice(0, max));
        word = word.slice(max);
      }
      if (!running) running = word;
      else if (word.length <= max) running += ' ' + word;
    }
    if (running) lines.push(running);
  }
  if (lines.length <= numberOfLines) return lines;
  const limited = lines.slice(0, numberOfLines);
  limited[limited.length - 1] = abbrev(limited.at(-1) + ' …', max);
  return limited;
}

function text(value, x, y, options = {}) {
  const { size = 22, fill = PALETTE.ink, bold = false, anchor = 'start',
    cols = Infinity, rows = Infinity, spacing = Math.round(size * 1.25) } = options;
  const lines = wrap(value, cols, rows);
  return `<text x="${x}" y="${y}" fill="${fill}" font-family="${font}" font-size="${size}" font-weight="${bold ? 700 : 400}" text-anchor="${anchor}">` +
         lines.map((line, i) => `<tspan x="${x}" dy="${i ? spacing : 0}">${escapeXML(line)}</tspan>`).join('') + '</text>';
}

function layoutFlow(model, direction) {
  const graph = new graphlib.Graph({ directed: true, multigraph: true });
  graph.setGraph({ rankdir: direction, marginx: 20, marginy: 20, nodesep: 27, ranksep: 53 });
  const ids = new Set(model.nodes.map(({ id }) => id));
  for (const node of model.nodes) {
    const lines = wrap(node.label, 20, 4);
    graph.setNode(node.id, { ...node, lines, width: Math.max(96, Math.max(...lines.map((v) => v.length)) * 8.5 + 32),
                            height: Math.max(46, lines.length * 20 + 19) });
  }
  model.edges.forEach((edge, i) => {
    if (!ids.has(edge.start) || !ids.has(edge.end)) return;
    const label = abbrev(edge.label, 29);
    graph.setEdge(edge.start, edge.end, { ...edge, label, width: label.length * 6.6, height: label ? 15 : 0 },
                  String(i));
  });
  layout(graph);
  return graph;
}

function flowChart(model, focus, x, y, w, h) {
  const direction = model.direction?.replace('TD', 'TB') || 'TB';
  const bestLayout = (portion) => [direction, /^[RL]/.test(direction) ? 'TB' : 'LR'].map((rankdir) => {
    const graph = layoutFlow(portion, rankdir);
    const scale = Math.min(w / graph.graph().width, h / graph.graph().height, 1.55);
    return { graph, scale };
  }).sort((a, b) => b.scale - a.scale)[0];
  const colors = new Set(focus);
  const neighbors = new Set(focus);
  for (const { start, end } of model.edges) {
    if (colors.has(start) || colors.has(end)) {
      neighbors.add(start);
      neighbors.add(end);
    }
  }
  const subset = (ids) => ({
    ...model,
    nodes: model.nodes.filter(({ id }) => ids.has(id)),
    edges: model.edges.filter(({ start, end }) => ids.has(start) && ids.has(end)),
  });
  let chosen = model;
  let fitted = bestLayout(chosen);
  for (const ids of [neighbors, colors]) {
    if (fitted.scale >= 0.92 || !ids.size) break;
    const portion = subset(ids);
    if (portion.nodes.length === chosen.nodes.length) continue;
    chosen = portion;
    fitted = bestLayout(chosen);
  }
  const { graph, scale } = fitted;
  const originX = x + (w - graph.graph().width * scale) / 2;
  const originY = y + (h - graph.graph().height * scale) / 2;
  const arrows = graph.edges().map((item) => {
    const edge = graph.edge(item);
    const active = colors.has(edge.start) && colors.has(edge.end);
    const tone = active ? PALETTE.green : '#819099';
    const points = edge.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return `<polyline points="${points}" fill="none" stroke="${tone}" stroke-width="${active ? 2.3 : 1.5}"` +
           (edge.dotted ? ' stroke-dasharray="5 4"' : '') +
           (edge.arrow ? ` marker-end="url(#${active ? 'arrow-active' : 'arrow'})"` : '') + '/>' +
           (edge.label && edge.x !== undefined
            ? rect(edge.x - edge.width / 2 - 2, edge.y - 9, edge.width + 4, 18, PALETTE.paper) +
              text(edge.label, edge.x, edge.y + 4, { size: 12, anchor: 'middle' })
            : '');
  }).join('');
  const marks = graph.nodes().map((id) => {
    const node = graph.node(id);
    const active = colors.has(id);
    return rect(node.x - node.width / 2, node.y - node.height / 2, node.width, node.height,
      active ? '#daefe9' : '#fffdf8', active ? PALETTE.green : '#a9b7ba', active ? 6 : 3) +
      text(node.lines.join('\n'), node.x, node.y - (node.lines.length - 1) * 10 + 5,
        { size: 17, spacing: 20, bold: active, anchor: 'middle' });
  }).join('');
  return {
    body: `<g transform="translate(${originX} ${originY}) scale(${scale})">${arrows}${marks}</g>`,
    excerpt: chosen.nodes.length < model.nodes.length,
  };
}

function sequenceChart(model, focus, x, y, w, h) {
  const positions = new Map(model.nodes.map((node, i) => [
    node.id, x + (i + 0.5) * w / model.nodes.length,
  ]));
  const active = new Set(focus);
  let body = '';
  for (const node of model.nodes) {
    const center = positions.get(node.id);
    body += rect(center - 73, y, 146, 37, active.has(node.id) ? '#daefe9' : '#fffdf8', '#a9b7ba', 4);
    body += text(node.label, center, y + 24, { size: 14, bold: true, anchor: 'middle' });
    body += line(center, y + 37, center, y + h, '#a9b7ba', 1.4, 'stroke-dasharray="6 5"');
  }
  const rowHeight = (h - 65) / Math.max(1, model.messages.length);
  model.messages.forEach((message, index) => {
    const left = positions.get(message.start);
    const right = positions.get(message.end);
    if (left === undefined || right === undefined) return;
    const top = y + 68 + index * rowHeight;
    const tone = active.has(message.start) && active.has(message.end) ? PALETTE.green : '#819099';
    if (left === right) {
      body += `<path d="M${left},${top} h32 v13 h-32" fill="none" stroke="${tone}" stroke-width="2" marker-end="url(#arrow)"/>`;
    } else {
      body += line(left, top, right, top, tone, 2, `marker-end="url(#arrow)" ${message.dotted ? 'stroke-dasharray="5 4"' : ''}`);
    }
    body += text(abbrev(message.label, left === right ? 28 : Math.max(26, Math.floor(Math.abs(left - right) / 8))),
      (left + right) / 2, top - 7, { size: 13, anchor: 'middle' });
  });
  return {body};
}

function panelParagraph(value, x, y, width, size = 26, rows = 7) {
  return text(value, x, y, { size, cols: Math.floor(width / (size * 0.52)), rows, spacing: Math.round(size * 1.36) });
}

function notesList(items, x, y, width, size = 24, maxRows = 4) {
  let nextY = y;
  return items.filter(Boolean).map((item, i) => {
    const chars = Math.floor((width - 58) / (size * 0.54));
    const rows = wrap(item, chars, maxRows).length;
    const current = nextY;
    nextY += Math.round(size * 1.35) * rows + 33;
    return rect(x, current - 16, 5, 22, i % 2 === 0 ? PALETTE.bright : PALETTE.blue) +
           text(item, x + 21, current, { size, cols: chars, rows: maxRows, spacing: Math.round(size * 1.35) });
  }).join('');
}

export function renderFrame(job, scene, index, diagram, model) {
  const p = PALETTE;
  const width = 1280;
  const height = 720;
  const intro = scene.type === 'intro';
  const header = intro ? scene.title : job.title;
  let body = rect(0, 0, width, height, p.backdrop);
  body += rect(0, 0, width, 5, p.bright);
  body += text(`PLATFORM ARCHITECTURE FIELDWORK     /     SESSION ${String(job.number).padStart(2, '0')}     /     ${job.id}`,
    60, 48, { size: 15, fill: p.neutral, bold: true });
  body += text(header, 60, intro ? 126 : 111, { size: intro ? 50 : 36, rows: 2, cols: intro ? 40 : 59, fill: p.white, bold: true });
  const progress = 1130 * (index + 1) / job.scenes.length;
  body += line(61, 675, 1192, 675, '#355261', 3);
  body += line(61, 675, 61 + progress, 675, p.bright, 4);
  body += text(`${index + 1} / ${job.scenes.length}`, 1230, 681, { size: 14, fill: p.neutral, anchor: 'end' });
  if (intro) {
    body += rect(60, 247, 1160, 377, p.paper, 'none', 10);
    body += text('In this lesson', 92, 300, { size: 23, fill: p.deep, bold: true });
    body += panelParagraph(scene.deck, 92, 351, 1050, 29, 3);
    body += notesList(scene.items, 96, 475, 1050, 25, 2);
  } else if (scene.type === 'mechanism') {
    body += rect(60, 187, 1160, 437, p.paper, 'none', 10);
    body += text(scene.title, 88, 234, { size: 27, bold: true });
    const svg = model.type === 'sequence'
      ? sequenceChart(model, diagram.steps[scene.diagramStep].focusNodes ?? [], 92, 282, 720, 306)
      : flowChart(model, diagram.steps[scene.diagramStep].focusNodes ?? [], 90, 279, 739, 306);
    body += svg.body;
    body += line(860, 257, 860, 588, p.lightLine);
    body += text(diagram.steps[scene.diagramStep].title, 884, 282, { size: 21, cols: 27, rows: 3, bold: true, fill: p.green });
    body += panelParagraph(diagram.steps[scene.diagramStep].detail, 884, 364, 305, 19, 9);
    if (svg.excerpt) body += text('Focused portion of the lesson diagram', 98, 601, { size: 14, fill: '#63737a' });
  } else if (scene.type === 'choice') {
    body += rect(60, 187, 1160, 437, p.paper, 'none', 10);
    body += text(scene.title, 90, 242, { size: 28, bold: true });
    scene.choices.forEach((choice, i) => {
      const left = 92 + i * 571;
      body += rect(left, 270, 523, 311, i ? '#e5edf0' : '#fffdf8', p.lightLine, 8);
      body += text(choice.option, left + 20, 312, { size: 23, cols: 36, rows: 2, bold: true, fill: p.green });
      body += text('Benefit', left + 20, 384, { size: 14, bold: true, fill: p.deep });
      body += panelParagraph(choice.benefit, left + 20, 417, 475, 19, 3);
      body += text('Trade-off', left + 20, 493, { size: 14, bold: true, fill: p.deep });
      body += panelParagraph(choice.cost, left + 20, 525, 475, 19, 2);
    });
  } else {
    const isPrompt = scene.type === 'prompt';
    const paper = isPrompt ? '#f6e7d7' : p.paper;
    body += rect(60, 187, 1160, 437, paper, 'none', 10);
    body += text(scene.title, 90, 244, { size: 28, bold: true, fill: isPrompt ? p.danger : p.ink });
    if (isPrompt) {
      body += panelParagraph(scene.items[0], 91, 319, 1071, 28, 4);
      body += line(91, 469, 1180, 469, '#c5ab98');
      body += panelParagraph(scene.items[1], 91, 521, 1060, 26, 3);
    } else if (scene.items.length === 1) {
      body += panelParagraph(scene.items[0], 91, 332, 1060, 27, 8);
    } else {
      body += notesList(scene.items, 93, 329, 1045, 25, 3);
    }
  }
  const markers = `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#819099"/></marker><marker id="arrow-active" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${p.green}"/></marker></defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${markers}${body}</svg>`;
}
