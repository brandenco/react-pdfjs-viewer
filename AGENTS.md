# Agent notes

React PDF viewer on `pdfjs-dist`. Setup, scripts and test layout: [CONTRIBUTING.md](CONTRIBUTING.md).

## Before you finish

- `pnpm check` and `pnpm test` pass.
- Any change a consumer can see gets an entry under **Unreleased** in `CHANGELOG.md`.
  Mark breaking changes under **Changed** (below 1.0, they ship in a minor release).

## Docs to keep in sync

The README repeats facts from `src/`. When you change one side, update the other:

| README section                        | Source of truth                                               |
| ------------------------------------- | ------------------------------------------------------------- |
| Provider props, `<PdfViewer>` props   | `src/headless/context.tsx`, `src/ui/PdfViewer.tsx`            |
| Hook index and hook sections          | Exports in `src/headless.ts` (every hook listed exactly once) |
| Components table                      | Exports in `src/headless.ts` and `src/ui.ts`                  |
| `<PdfPages>`, `<PdfThumbnails>` props | `src/headless/PdfPages.tsx`, `src/headless/PdfThumbnails.tsx` |
| Theming tokens, Layout                | `src/css/core.css`, `src/css/ui.css`                          |
| Stable selectors                      | Class names and `data-*` attributes in `src/` (public API)    |
| Bundle size table                     | `pnpm test:bundle` output                                     |
| Examples table                        | `example/src/examples/`                                       |
| Development scripts (CONTRIBUTING)    | `package.json` scripts                                        |

The JSDoc on public props and hooks says the same as the README; keep the defaults
identical. README code snippets must typecheck: paste them into a file under `example/`
and run `pnpm typecheck`.

## Conventions

- Headless code (`src/headless`, `src/core`) never imports `src/ui`. No JavaScript imports
  CSS. `test/bundle` enforces both.
- All CSS goes in the `rpv.core` or `rpv.ui` layer. The build wraps selectors in `:where()`.
- Optional props are typed `?: T | undefined` (`exactOptionalPropertyTypes`).
- Support pdf.js 6.0 onward. `pnpm test:compat` runs the stories against 6.0.
- Size budgets in `test/bundle` are deliberate. Raise one only with the feature that
  needs it, and update the README size table.
