# Platform Architecture Fieldwork

<!-- cspell:words Kokoro NumPy ONNX Misaki spaCy safetensors espeakng phonemizer num2words -->

An interactive tutorial for engineers learning to design and operate hybrid infrastructure. The 12 fast-track and 18 in-depth sessions cover the 173 topics in the knowledge map. Eight networking field labs add practice with campus, branch, data centre and Azure forwarding decisions. Examples use synthetic organizations, workloads, identifiers and numbers.

## Run locally

Use Node.js 24. The minimum supported version is 22.23.4.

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

CI checks curriculum coverage, instructional gates, Mermaid syntax and focus steps, media coverage, external references, spelling, generated links, public-tree exclusions, known secret patterns and the production build. Run `npm run check:references` to probe the published curriculum references before a change. The check prints the sources that restrict automated access and have a recorded human-readable verification.

The dependency overrides select patched releases for SVG selectors and math rendering.

The Pages workflow deploys a successful build from the default branch. Configure GitHub Pages to use GitHub Actions. The nightly merge workflow accepts a same-repository nightly pull request whose checks pass and whose changed files belong to the named session. It dispatches the Pages deployment after merging.

## Lecture video and session audio

Each lesson includes a short video, English captions and a transcript. Videos use the lesson content and diagrams, with worked cases and a pause before the diagnostic answer. Session audio follows two synthetic presenters through a worked example and recall prompts.

The video pipeline is code-based. The media plan supplies the narration and lesson diagrams. Kokoro produces the audio and caption timeline, the renderer changes the diagrams and evidence panels at narration cues, and FFmpeg packages the result as an MP4 with timeline navigation. Diagram labels use outlines from the bundled Geist font so the renderer can produce readable frames on machines without system fonts.

To regenerate, use Python 3.11 with `sherpa-onnx==1.13.8` and `numpy==2.4.6`, and FFmpeg with the H.264 and AAC encoders. Download the Kokoro v1.0 archive from the [Sherpa model releases](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models) and keep the unpacked model and render cache outside the checkout. The archive is named `kokoro-multi-lang-v1_0.tar.bz2` and has SHA-256 `554078e536e7f426be00f3bda601307dbc26b3baa3607af962abe61fe167c25c`.

```sh
node scripts/media/plan.mjs /path/to/scratch/plan.json
python scripts/media/narrate.py --plan /path/to/scratch/plan.json --work /path/to/scratch --model /path/to/kokoro-multi-lang-v1_0
node scripts/media/render.mjs --plan /path/to/scratch/plan.json --work /path/to/scratch --ffmpeg /path/to/ffmpeg
TUTORIAL_REQUIRE_MEDIA=1 npm run check
```

To review a single lesson, pass `--only 3-5-7` to both commands and `--preview` to the renderer. Preview files stay in the scratch directory. To resume a batch, pass `--missing` to the narration command. Session hooks and chapter handoffs live under `scripts/media/`.

On Apple Silicon, give the narration command `--backend mlx --processes 1 --model-file kokoro-v1_0.safetensors` with a local [Kokoro MLX checkpoint](https://huggingface.co/mlx-community/Kokoro-82M-bf16/tree/a71e4d38b236d968966a2002c4c895dbd12b1c3c). The checkpoint directory needs `config.json`, `kokoro-v1_0.safetensors` and the `af_heart` and `am_michael` voice files in `voices/`. The checkpoint file’s SHA-256 is `4e9ecdf03b8b6cf906070390237feda473dc13327cb8d56a43deaa374c02acd8`.

Install `mlx-audio==0.6.13`, `misaki==0.9.4`, `spacy==3.8.21`, `espeakng-loader==0.2.4`, `phonemizer-fork==3.3.2` and `num2words==0.5.14` in the narration environment for this backend. Install the [small English spaCy model](https://github.com/explosion/spacy-models/releases/tag/en_core_web_sm-3.8.0) so pronunciation can run locally.

Tutorial content is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Application and lab code use the MIT license in [LICENSE](./LICENSE).
