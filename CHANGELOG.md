# Changelog

Until 1.0, a minor release (0.2 → 0.3) may break things; a patch release doesn't. Each
breaking change is listed under **Changed**.

## Unreleased

### Docs

- README restructured: headless quickstart, provider props table, a hook index, layout
  requirements, pdf.js asset URLs, migrating from pdf.js, browser support and versioning.
- Development and test docs moved to `CONTRIBUTING.md`.
- This changelog, included in the npm package.

## 0.2.0 - 2026-12-03

### Added

- `labels` on `PdfViewerProvider` and `PdfViewer`, to translate every text the viewer
  sets. English defaults exported as `defaultLabels` (`/headless`) and `defaultUiLabels`
  (`/ui`).
- `onActionError(error, action)` on the provider, for failed searches, outline jumps,
  prints, downloads and full screen. Without it, errors go to `reportError`.
- `PdfThumbnails`: `thumbnailClassName` and `thumbnailStyle` (a value, or a function of
  `{ isCurrent, pageNumber }`), and `width="auto"` to fill the list as it resizes.
- An optional `view` argument to `store.load()`.

### Changed

- `initialScale` and `initialPage` are read each time a document loads, not only when
  the provider mounts. Changing them now applies to the next `src`.
- `core.css` gives `.rpv-page` a white background (`--rpv-page-background`). Apps that
  relied on transparent pages need to override it.
- `core.css` outlines the current thumbnail's image and shows a dashed focus ring on it,
  in `--rpv-accent`, and removes the thumbnail button's own focus outline.
- `useFindShortcut` only handles plain Cmd/Ctrl+F. Shift and Alt combinations and
  Ctrl+Cmd+F are left to the browser.
- `PdfThumbnailsProps["width"]` is `number | "auto"`.

## 0.1.1 - 2026-11-14

### Docs

- README updates.

## 0.1.0 - 2026-11-14

First release.
