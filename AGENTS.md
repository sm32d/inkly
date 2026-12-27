# Working on Inkly with Codex

Inkly is a Windows PDF and image viewer-editor: Vite + TypeScript web UI in `src/`, wrapped by Tauri 2 in `src-tauri/`. The landing page for inkly.sume.uk is a static site in `site/`.

Read first: [PRODUCT.md](PRODUCT.md) (who and why), [DESIGN.md](DESIGN.md) (the "Security Paper" design system), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (where things live).

## Commands

- `npm run dev` web version at http://localhost:5173; `npm run build` type-checks and builds (run before finishing); `npm test` runs the Vitest unit tests (mark rotation, PDF annotation round-trip). Add a test when you touch `annot.ts` or `pdfannots.ts`.
- `npx tauri build` makes the Windows installer; see [docs/BUILDING.md](docs/BUILDING.md). Rust must be on PATH.
- Landing page: `npx vite site --port 5190`.

## Rules

- No UI framework; DOM is built with the `h()` helper. Colours, spacing and type come from CSS variables, never hard-coded.
- `src/main.ts` only wires things together. Interface code lives in `src/ui/`, one file per concern; put a command that a menu, button and shortcut all trigger in `ui/commands.ts` once instead of copying it.
- Mark geometry is stored as fractions of the page so zoom, rotation and export keep working.
- Never use Apple's name or marks in the product or the site.
- Whenever you change or add anything, update every doc it touches in the same change: `docs/USER_GUIDE.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/BUILDING.md`, `AGENTS.md`, `PRODUCT.md`/`DESIGN.md` if they are affected, and the landing page in `site/`. Keep one copy of each fact and link to it instead of repeating it. Adding or removing a library means updating the list at `site/third-party/index.html` (the About dialog links to it) and the table in `docs/ARCHITECTURE.md`.
- Update `docs/USER_GUIDE.md` and affected screenshots in `site/assets/img` (the one copy; the guide, README and website all use it) when the UI changes, then run `npm run site:help` to regenerate the website's Help and FAQ page (`site/help/index.html`, CI fails if it is stale).

## Shared tooling

The shared Impeccable skill is vendored in `.claude/skills/impeccable`. Local Codex skills and hooks in `.agents/` and `.codex/` stay untracked. Shared design context lives in `.impeccable/` with personal settings and scratch work excluded by `.gitignore`.
