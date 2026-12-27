# Platform Architecture Fieldwork

An interactive tutorial for engineers learning to design and operate hybrid infrastructure. Start with the 12 fast-track sessions, then study the 18 in-depth sessions. Together they cover all 173 curriculum topics. Examples use synthetic organizations, workloads, identifiers and numbers.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
npm run check
```

Serve the production build with `npm run preview`. GitHub project Pages typically uses a repository subpath. Set `TUTORIAL_SITE` to the origin and `TUTORIAL_BASE` to the subpath to preview that build.

## Framework choice

| Framework | Fit |
| --- | --- |
| Astro Starlight | Automatic static Pagefind search, dark mode, nested sidebar, MDX and Astro components. The quiz, Mermaid walk, flashcards and checklist use small browser scripts on static pages. |
| Docusaurus | Nested sidebars, dark mode, MDX, Mermaid integration and React extensions. For offline static search it needs a community adapter, while its first-party search integration uses Algolia. Its versioned documentation features suit versioned products. |
| Material for MkDocs | Built-in search, theme palettes and Markdown diagrams. Quiz, browser state and step controls would use additional custom JavaScript and templates alongside the Python toolchain. |

Starlight supplies the documentation shell and search. Session JSON uses a shared, checked page template. Browser code runs only for controls on the page.

- [Starlight sidebar](https://starlight.astro.build/guides/sidebar/)
- [Docusaurus search](https://docusaurus.io/docs/search)
- [Material for MkDocs search](https://squidfunk.github.io/mkdocs-material/setup/setting-up-site-search/)

## Add or review content

Copy the structure of an existing file in `content/`. Each session lists its lessons in teaching order. Each lesson includes its own mechanism, diagram focus, worked example, failure decision, five review questions, sources and checklist. Use stable curriculum IDs from `content/curriculum.json`. Use the diagram component for text-based flows and provide a readable text equivalent. The site builds session and lesson routes from the JSON.

Verify source pages directly and verify each cited video’s identity, duration and excerpt before adding it. Keep case studies synthetic. Put runnable lab files in `public/labs/` and include the run, expected result, break-and-fix, teardown and cost details in the session.

CI checks complete coverage by curriculum ID, schema and instructional gates, Markdown, spelling, generated hyperlinks, public-tree exclusions, known secret patterns and the production build. The Pages workflow deploys a successful build from the default branch. Configure GitHub Pages to use GitHub Actions. The nightly merge workflow accepts a same-repository nightly pull request whose checks pass and whose changed files belong to the named session. It dispatches the Pages deployment after merging.

Tutorial content is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Application and lab code use the MIT license in [LICENSE](./LICENSE).
