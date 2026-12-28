# Changelog

Until 1.0, a minor release (0.2 → 0.3) may break things; a patch release doesn't. Each
breaking change is listed under **Changed**.

## 0.2.1 - 2026-12-28

### Fixed

- Search finds text with curly quotes, Unicode hyphens and fractions (`don't` matches
  `don’t`), real hyphens at a line end (`COVID-19`), and Chinese and Japanese text broken
  across lines, as pdf.js does.
- Fit zoom no longer flickers between two scales where scrollbars take up space.
- A search your app starts is no longer cleared by a search field that opens with it, and
  the field shows its query.
- Thumbnails stay where the user scrolled while page sizes load or the list resizes, and
  keep their image until the new size is ready.
- An error thrown by `onDocumentLoad` is reported (`reportError`) instead of replacing the
  document with an error message, and changing the viewer in that callback no longer
  calls it again.
- Pages whose text or links can't be read are shown without them instead of blank.
- Pages with a `UserUnit` have the right size, and stay correct at high zoom. The scale
  of page overlays includes it.
- Leaving the page field empty stays on the page instead of going to page 1.
- Going to the next result when there's only one keeps it in view.
- A document that opens at a page of another size than page 1 is fitted to that page.
- pdf.js and the search code are loaded again after a failed download, without reloading
  the page.
- Pages and thumbnails are redrawn when the screen's pixel density changes.
- Cmd/Ctrl+F focuses the search bar when it's already open.
- Canceled printing is no longer reported to `onActionError`.
- An outline entry that points back to an earlier page is no longer always marked current.
- `initialScale` respects `minScale` and `maxScale`, and `NaN` pages, scales and rotations
  are ignored.
- `store.load()` closes the previous document even if its cleanup wasn't called.

### Performance

- Zooming redraws only the page's canvas, which also keeps the text selection.
- Pages are sharp sooner after a zoom: `zoomRenderDelay` defaults to 200 ms, not 400.
- Page sizes load from the current page outwards, so a jump far into a very large
  document settles sooner.
- Search uses much less memory in documents with non-ASCII text.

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
