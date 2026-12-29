import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { loadCatalog } from './src/lib/catalog.mjs';
import { networkLabs, networkingSlug } from './src/lib/networking.mjs';
import { curriculumSlug, groupAnchor, lessonSlug, sessionSlug, siteHref } from './src/lib/routes.mjs';

const { curriculum, available, lessonIds } = loadCatalog();
const base = process.env.TUTORIAL_BASE || '/';
const sessionLinks = (sessions) => sessions.map(({ number, title }) => ({
  label: `${number}. ${title}`, slug: sessionSlug(number),
}));
const core = sessionLinks(available.filter(({ number }) => number <= curriculum.sessions.length));
const depth = sessionLinks(available.filter(({ number }) => number > curriculum.sessions.length));

export default defineConfig({
  site: process.env.TUTORIAL_SITE || 'http://localhost:4321',
  base,
  integrations: [starlight({
    title: 'Platform Architecture Fieldwork',
    description: 'Practise infrastructure and platform architecture with diagrams, decisions, and teach-backs.',
    customCss: ['@fontsource-variable/geist', './src/styles/fieldwork.css'],
    components: { Hero: './src/components/HeroSlot.astro' },
    sidebar: [
      { label: 'Start here', slug: '' },
      { label: 'Curriculum checklist', slug: curriculumSlug },
      { label: 'Fast-track sessions', items: core },
      { label: 'Networking field labs', collapsed: true, items: [
        { label: 'Lab overview', slug: networkingSlug },
        ...networkLabs.map(({ slug, title }) => ({ label: title, slug: `${networkingSlug}/${slug}` })),
      ] },
      ...(depth.length ? [{ label: 'In-depth sessions', collapsed: true, items: depth }] : []),
      { label: 'Knowledge map', collapsed: true, items: curriculum.categories.map((category) => ({
        label: `${category.id}. ${category.title}`, collapsed: true,
        items: category.groups.map((group) => {
          const lessons = group.items.filter(({ id }) => lessonIds.has(id));
          return lessons.length ? {
            label: `${group.id} ${group.title}`,
            items: lessons.map(({ id, title }) => ({ label: `${id} ${title}`, slug: lessonSlug(id) })),
          } : { label: `${group.id} ${group.title}`, link: siteHref(base, curriculumSlug, groupAnchor(group.id)) };
        }),
      })) },
    ],
  })],
});
