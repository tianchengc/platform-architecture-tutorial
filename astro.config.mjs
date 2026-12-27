import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { readFileSync, readdirSync } from 'node:fs';

const curriculum = JSON.parse(readFileSync('./content/curriculum.json'));
const sessions = readdirSync('./content')
  .filter((file) => /^session-\d+\.json$/.test(file))
  .map((file) => JSON.parse(readFileSync('./content/' + file)));
const ready = new Set(sessions.flatMap(({ nodes }) => nodes.map(({ id }) => id)));

export default defineConfig({
  site: process.env.TUTORIAL_SITE || 'http://localhost:4321',
  base: process.env.TUTORIAL_BASE || '/',
  integrations: [starlight({
    title: 'Platform Architecture Fieldwork',
    description: 'Practise infrastructure and platform architecture with diagrams, decisions, and teach-backs.',
    customCss: ['./src/styles/fieldwork.css'],
    sidebar: [
      { label: 'Start here', slug: '' },
      { label: 'Curriculum checklist', slug: 'curriculum' },
      { label: 'Fast-track sessions', items: sessions.map(({ number, title }) => ({
        label: `${number}. ${title}`, slug: `sessions/${number}`,
      })) },
      { label: 'Knowledge map', items: curriculum.categories.map((category) => ({
        label: `${category.id}. ${category.title}`, collapsed: true,
        items: category.groups.map((group) => {
          const lessons = group.items.filter(({ id }) => ready.has(id));
          return lessons.length ? {
            label: `${group.id} ${group.title}`,
            items: lessons.map(({ id, title }) => ({ label: `${id} ${title}`, slug: `lessons/${id.replaceAll('.', '-')}` })),
          } : { label: `${group.id} ${group.title}`, link: `/curriculum/#group-${group.id.replaceAll('.', '-')}` };
        }),
      })) },
    ],
  })],
});
