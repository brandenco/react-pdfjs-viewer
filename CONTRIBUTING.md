# Contributing

## Development

Node 26 LTS and pnpm 12 are pinned in `mise.toml`. If you have
[mise](https://mise.jdx.dev) installed:

```sh
mise install        # installs the pinned Node and pnpm
mise run setup      # pnpm install + Chromium for the browser tests
```

mise also adds `node_modules/.bin` to your PATH, so you can run `oxlint`, `vitest` and
other tools without `pnpm exec`.

Without mise, use pnpm 12 (pinned in `packageManager`). It downloads the pinned Node
version (`devEngines.runtime`) for scripts automatically.

```sh
pnpm install
pnpm exec playwright install chromium   # once, for browser tests
pnpm example        # the example app on http://localhost:5173
pnpm build:example  # builds it into example-dist/
pnpm storybook      # stories on http://localhost:6006: every viewer state, plus a11y panel
pnpm test           # everything below
pnpm test:main      # unit tests + every story as a browser test (axe included)
pnpm test:compat    # the stories again, against pdf.js 6.0
pnpm test:watch     # unit tests + stories, re-running what changed
pnpm check          # tsc (TypeScript 7) + type-aware oxlint + oxfmt --check
pnpm build          # tsc → dist/ (ESM + .d.ts) and the CSS files
pnpm test:bundle    # builds dist/, then bundles small consumer apps against it
pnpm lint:pkg       # publint + are-the-types-wrong against the packed tarball
```

The example app in `example/` is a Vite app that imports the package by name, the same
way your app would, but runs against `src/`.

## Tests

- `test/unit/` has Vitest unit tests for `src/core/`. They run in Node, using pdf.js'
  Node build for tests that read real documents.
- `test/stories/` has the Storybook stories. Every story is also a test: Vitest renders
  it in Chromium, runs its `play` function, then runs axe, and any accessibility
  violation fails the test. Storybook's "Run tests" button runs them too.
- `test/vitest.compat.config.ts` runs the stories again against pdf.js 6.0, the oldest
  supported version. It's a separate config because Storybook's test runner only allows
  one story project per Vitest config.
- `test/bundle/` builds small consumer apps against `dist/` through the package's
  `exports`. It checks that headless imports never pull in the UI (both in the final
  bundle and in the import graph a dev server would load), that no JavaScript imports
  CSS, and that bundles stay within their gzip size budgets. It also checks the
  published CSS: that rules are layered and every selector has zero specificity.
- `test/fixtures/` generates PDFs in memory, so tests don't need network access or
  binary files. The "extras" fixture adds an outline, links, page labels and document
  info.

`scripts/build-css.ts` builds `dist/core.css` and `dist/ui.css` from `src/css/` with
Lightning CSS. It inlines `core.css` into `ui.css` and wraps every selector in
`:where()`.

## Releasing

Below 1.0, a minor version (0.2 → 0.3) may break things and a patch version doesn't.
Bump `version` in `package.json`, merge to main, then push a matching `v*` tag. The
Publish workflow checks the tag and publishes to npm.
