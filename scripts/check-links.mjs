import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'parse5';

const output = path.resolve('dist');
const base = (process.env.TUTORIAL_BASE || '/').replace(/\/$/, '');
const origin = new URL(process.env.TUTORIAL_SITE || 'http://localhost:4321').origin;
const pages = new Map();
const cache = new Map();
const attributesOf = (node) => new Map((node.attrs ?? []).map(({ name, value }) => [name, value]));

function recordHtml(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) recordHtml(filename);
    if (entry.isFile() && filename.endsWith('.html')) {
      const relative = path.relative(output, filename).split(path.sep).map(encodeURIComponent).join('/');
      pages.set(base + '/' + relative.replace(/(^|\/)index\.html$/, '$1'), filename);
    }
  }
}

function sourceCandidates(value) {
  // Commas inside URLs (including data URIs) are part of the URL. The
  // whitespace after a URL starts its optional width or density descriptor.
  const candidates = [];
  let remaining = value.trim();
  while (remaining) {
    const token = remaining.match(/^[^\s]+/)?.[0] ?? '';
    const url = token.replace(/,+$/, '');
    if (url) candidates.push(url);
    remaining = remaining.slice(token.length).trimStart();
    if (url === token) {
      const separator = remaining.indexOf(',');
      remaining = separator === -1 ? '' : remaining.slice(separator + 1).trimStart();
    }
  }
  return candidates;
}

function scan(filename) {
  if (cache.has(filename)) return cache.get(filename);
  const result = { ids: new Set(), links: [], players: [] };
  function visit(node) {
    const attributes = attributesOf(node);
    if (attributes.has('id')) result.ids.add(attributes.get('id'));
    if (node.tagName === 'a' && attributes.has('name')) result.ids.add(attributes.get('name'));
    if (['video', 'audio'].includes(node.tagName)) {
      const sources = (node.childNodes ?? []).filter((child) => child.tagName === 'source').map(attributesOf);
      const tracks = (node.childNodes ?? []).filter((child) => child.tagName === 'track').map(attributesOf);
      result.players.push({
        tag: node.tagName,
        controls: attributes.has('controls'),
        label: attributes.get('aria-label'),
        sources: [attributes.get('src'), ...sources.map((source) => source.get('src'))],
        poster: attributes.get('poster'),
        captions: tracks.filter((track) => track.get('kind') === 'captions' && track.get('srclang') === 'en')
          .map((track) => track.get('src')),
      });
    }
    for (const attribute of ['href', 'src', 'poster', 'srcset', 'imagesrcset']) {
      if (!attributes.has(attribute)) continue;
      if (filename === path.join(output, '404.html') && attributes.get('rel') === 'canonical') continue;
      const value = attributes.get(attribute);
      const targets = attribute.endsWith('srcset') ? sourceCandidates(value) : [value];
      for (const target of targets) {
        result.links.push({ target, attribute, tag: node.tagName, download: attributes.has('download') });
      }
    }
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(parse(fs.readFileSync(filename, 'utf8'), { scriptingEnabled: false }));
  cache.set(filename, result);
  return result;
}

function outputFile(pathname) {
  const relative = path.resolve(output, '.' + pathname.slice(base.length));
  if (relative !== output && !relative.startsWith(output + path.sep)) return;
  return [path.join(relative, 'index.html'), relative].find((filename) => fs.statSync(filename, { throwIfNoEntry: false })?.isFile());
}

function validate(route, link) {
  const { target, attribute, tag, download } = link;
  let url;
  try {
    if (!target.trim()) return 'empty URL';
    url = new URL(target, origin + route);
    if (['mailto:', 'tel:'].includes(url.protocol) && tag === 'a' && attribute === 'href') return;
    if (url.protocol === 'data:' && ((tag === 'a' && download) || /^data:(image|audio|video)\//i.test(target))) return;
    if (!['http:', 'https:'].includes(url.protocol)) return 'unsupported URL protocol';
    if (url.origin !== origin) return;
    const clean = decodeURIComponent(url.pathname);
    if (base && clean !== base && !clean.startsWith(base + '/')) return 'escapes the Pages base path';
    const file = outputFile(clean);
    if (!file) return 'target file does not exist';
    if (url.hash && file.endsWith('.html') && !scan(file).ids.has(decodeURIComponent(url.hash.slice(1)))) return 'target anchor does not exist';
    return null;
  } catch (error) {
    if (error instanceof TypeError || error instanceof URIError) return 'malformed URL';
    throw error;
  }
}

recordHtml(output);
const failures = new Set();
const assetUrl = (relative) => base + '/' + relative;
const mediaCatalog = path.join(output, 'media-catalog.json');
let checkedPlayers = 0;
if (fs.existsSync(mediaCatalog)) {
  const catalog = JSON.parse(fs.readFileSync(mediaCatalog, 'utf8'));
  function verifyPlayer(route, entry, tag) {
    const file = pages.get(route);
    const matches = file && scan(file).players.some((player) =>
      player.tag === tag && player.controls && player.label &&
      player.sources.includes(assetUrl(entry[tag])) &&
      (tag === 'audio' ||
        (player.poster === assetUrl(entry.poster) && player.captions.includes(assetUrl(entry.captions))))
    );
    if (matches) checkedPlayers++;
    else failures.add(`${route}: missing accessible player for ${entry[tag]}`);
  }
  for (const [id, entry] of Object.entries(catalog.lessons)) {
    verifyPlayer(`${base}/lessons/${id.replaceAll('.', '-')}/`, entry, 'video');
  }
  for (const [number, entry] of Object.entries(catalog.sessions)) {
    verifyPlayer(`${base}/sessions/${number}/`, entry, 'audio');
  }
} else if (process.env.TUTORIAL_REQUIRE_MEDIA === '1') {
  failures.add('No media catalog found in the build output.');
}

let checked = 0;
for (const [route, filename] of pages) {
  for (const link of scan(filename).links) {
    const issue = validate(route, link);
    if (issue) failures.add(`${route}: ${link.attribute}="${link.target}" — ${issue}`);
    if (issue === null) checked++;
  }
}
if (!pages.size) failures.add('No HTML pages found in the build output.');
if (failures.size) {
  console.error([...failures].join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Checked ${checked} internal references across ${pages.size} HTML pages.`);
  if (checkedPlayers) console.log(`Verified ${checkedPlayers} media players in the rendered pages.`);
}
