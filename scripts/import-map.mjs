import { readFileSync, writeFileSync } from 'node:fs';

const source = readFileSync(process.argv[2], 'utf8');
const map = source.split('## Fast-track walkthrough')[0];
const categories = [];
let category;
let group;
for (const line of map.split('\n')) {
  const section = line.match(/^## (\d+)\. (.+?) \[(P\d(?:\/P\d)?)\]$/);
  const grouping = line.match(/^### (\d+\.\d+) (.+?)(?: \[(P\d)\])?$/);
  const leaf = line.match(/^- (\d+\.\d+\.\d+) (.+?) ((?:\[[KSAP]\])+)$/);
  if (section) {
    category = { id: section[1], title: section[2], priority: section[3], groups: [] };
    categories.push(category);
  } else if (grouping) {
    group = { id: grouping[1], title: grouping[2], priority: grouping[3] ?? category.priority, items: [] };
    category.groups.push(group);
  } else if (leaf) {
    group.items.push({ id: leaf[1], title: leaf[2], tags: [...leaf[3].matchAll(/\[([KSAP])\]/g)].map((tag) => tag[1]) });
  }
}

const all = categories.flatMap((entry) => entry.groups.flatMap((part) => part.items));
if (categories.length !== 12 || all.length !== 173 || new Set(all.map(({ id }) => id)).size !== 173) {
  throw new Error('The supplied curriculum must contain 12 categories and 173 distinct leaf IDs.');
}
const sessions = [...source.matchAll(/^\| (\d+) \| (.+?) \| ([\d., –-]+) \|$/gm)].map(([, number, title, nodeList]) => ({
  number: Number(number),
  title,
  nodes: nodeList.split(', ').flatMap((element) => {
    const [first, last] = element.split('–');
    if (!last) return [first];
    const start = all.findIndex(({ id }) => id === first);
    const end = all.findIndex(({ id }) => id === last);
    if (start < 0 || end < start) throw new Error(`Invalid session range ${element}`);
    return all.slice(start, end + 1).map(({ id }) => id);
  }),
}));
if (sessions.length !== 12 || sessions.some((session) => session.nodes.some((id) => !all.some((node) => node.id === id)))) {
  throw new Error('Core spine must contain 12 valid sessions.');
}
writeFileSync(new URL('../content/curriculum.json', import.meta.url), JSON.stringify({ categories, sessions }, null, 2) + '\n');
