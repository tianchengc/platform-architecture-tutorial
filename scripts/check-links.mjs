import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'parse5';

const base = (process.env.TUTORIAL_BASE || '/').replace(/\/$/, '');
const origin = new URL(process.env.TUTORIAL_SITE || 'http://localhost:4321').origin;
const pages = new Map();
const cache = new Map();
function recordHtml(directory) {
  for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, item.name);
    if (item.isDirectory()) recordHtml(filename);
    if (item.isFile() && filename.endsWith('.html')) {
      const id = base + '/' + path.relative('dist', filename).replace(/index\.html$/, '');
      pages.set(id, filename);
    }
  }
}
function scan(filename) {
  if (cache.has(filename)) return cache.get(filename);
  const result = { ids: new Set(), urls: [] };
  function visit(node) {
    for (const { name, value } of node.attrs ?? []) {
      if (name === 'id') result.ids.add(value);
      if ((name === 'href' || name === 'src') && !(filename.endsWith('/404.html') && node.attrs.some(({name, value}) => name === 'rel' && value === 'canonical'))) result.urls.push(value);
    }
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(parse(fs.readFileSync(filename, 'utf8')));
  cache.set(filename, result);
  return result;
}

recordHtml('dist');
let checked = 0;
const failures = new Set();
for (const [route, filename] of pages) {
  for (const href of scan(filename).urls) {
    const url = new URL(href, origin + route);
    if (url.origin !== origin) continue;
    checked++;
    const clean = decodeURIComponent(url.pathname);
    if (base && clean !== base && !clean.startsWith(base + '/')) {
      failures.add(`${route}: ${href} escapes the Pages base path`);
      continue;
    }
    const local = 'dist' + clean.slice(base.length);
    const target = [path.join(local, 'index.html'), local].find((item) => fs.existsSync(item) && fs.statSync(item).isFile());
    if (!target || (url.hash && target.endsWith('.html') && !scan(target).ids.has(decodeURIComponent(url.hash.slice(1))))) {
      failures.add(`${route}: broken link ${href}`);
    }
  }
}
if (failures.size) {
  console.error([...failures].join('\n'));
  process.exitCode = 1;
} else console.log(`Checked ${checked} internal references across ${pages.size} HTML pages.`);
