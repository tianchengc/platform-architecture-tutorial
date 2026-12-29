import { readFileSync } from 'node:fs';
import { create } from 'fontkitten';

const subsets = ['latin', 'latin-ext', 'extra'].map((subset) => {
  const fontFile = import.meta.resolve(`@fontsource-variable/geist/files/geist-${subset}-wght-normal.woff2`);
  return create(readFileSync(new URL(fontFile)));
});
const glyphs = new Map();

function glyphFor(character) {
  if (!glyphs.has(character)) {
    const code = character.codePointAt(0);
    const font = subsets.find((subset) => subset.hasGlyphForCodePoint(code));
    if (!font) throw new Error(`Missing lecture glyph ${JSON.stringify(character)} (U+${code.toString(16)})`);
    const glyph = font.glyphForCodePoint(code);
    glyphs.set(character, { path: glyph.path.toSVG(), advance: glyph.advanceWidth });
  }
  return glyphs.get(character);
}

const characters = (value) => Array.from(String(value).normalize('NFC'));
const unitsPerEm = subsets[0].unitsPerEm;

export function textWidth(value, size) {
  return characters(value).reduce((sum, character) => sum + glyphFor(character).advance, 0) * size / unitsPerEm;
}

export function wrapText(value, width, size) {
  return String(value).split(/\n/).flatMap((paragraph) => {
    const lines = [];
    let row = '';
    for (let word of paragraph.trim().split(/\s+/).filter(Boolean)) {
      const combined = row ? row + ' ' + word : word;
      if (textWidth(combined, size) <= width) {
        row = combined;
        continue;
      }
      if (row) lines.push(row);
      while (textWidth(word, size) > width) {
        let end = 1;
        while (end < word.length && textWidth(word.slice(0, end + 1), size) <= width) end++;
        lines.push(word.slice(0, end));
        word = word.slice(end);
      }
      row = word;
    }
    if (row) lines.push(row);
    return lines;
  });
}

export function fitText(value, width, { size, minSize, rows }) {
  for (let current = size; current >= minSize; current--) {
    const lines = wrapText(value, width, current);
    if (lines.length <= rows) return { lines, size: current };
  }
  throw new Error(`Lecture text exceeds its allotted ${rows} lines: ${value}`);
}

export function outlineText(value, x, y, { size, fill, bold = false, anchor = 'start' }) {
  const scale = size / unitsPerEm;
  const width = textWidth(value, size);
  const origin = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  let offset = 0;
  let paths = '';
  for (const character of characters(value)) {
    const glyph = glyphFor(character);
    if (glyph.path) paths += `<path d="${glyph.path}" transform="translate(${offset} 0)"/>`;
    offset += glyph.advance;
  }
  // Geometry survives SVG rasterizers that have no registered system fonts.
  const weight = bold ? `stroke="${fill}" stroke-width="23" stroke-linejoin="round"` : '';
  return `<g fill="${fill}" ${weight} transform="translate(${origin} ${y}) scale(${scale} -${scale})">${paths}</g>`;
}
