# react-pdfjs-viewer

[![npm](https://img.shields.io/npm/v/@brandenco/react-pdfjs-viewer)](https://www.npmjs.com/package/@brandenco/react-pdfjs-viewer)
[![CI](https://github.com/brandenco/react-pdfjs-viewer/actions/workflows/ci.yml/badge.svg)](https://github.com/brandenco/react-pdfjs-viewer/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@brandenco/react-pdfjs-viewer)](LICENSE)

A virtualized React PDF viewer built on [`pdfjs-dist`](https://github.com/mozilla/pdf.js).
Drop in the full viewer, rebuild it from its parts, or skip the UI entirely and use the
hooks. All three run on the same engine.

1. **Complete viewer**: `<PdfViewer src="…" />`, with a toolbar, sidebar and search.
2. **Composable**: the same toolbar, buttons, sidebar, outline and search bar, arranged
   your way.
3. **Headless**: hooks and rendering primitives. None of the UI or its CSS ends up in
   your bundle.

**[Live demo](https://brandenco.github.io/react-pdfjs-viewer/)**: every viewer state in
Storybook.

## Features

- **Virtualized.** Only pages near the viewport are mounted. Off-screen canvases are
  released, and pages you scroll past quickly never render. Page 1 appears right away,
  and the rest of the page sizes load in afterwards without moving your scroll position.
- **Navigation.** Page numbers and page labels ("iv", "A-1"), internal and external
  links, the document outline, and named destinations.
- **Zoom.** Zoom steps, fit page, fit width, and Ctrl/⌘ + wheel or trackpad pinch that
  zooms around the pointer.
- **Search.** Results stream in on large documents and are highlighted with the CSS
  Custom Highlight API. It matches text however it's encoded, including ligatures ("ﬁ"),
  curly quotes, full-width letters, words hyphenated across lines, and optionally accents.
- **Isolated styles.** All CSS lives in the `rpv` cascade layer, so it never overrides
  your styles, and any rule you write overrides it.
- **SSR-safe.** pdf.js is only loaded on the client.

Also included: rotation, printing, full screen, download, a text selection / hand tool,
virtualized thumbnails, and document properties and permissions.

## Why this one?

If you're picking a PDF viewer for React, you're usually choosing between:

- **A rendering library** like [`react-pdf`](https://github.com/wojtekmaj/react-pdf). It
  gives you components that render a document and its pages, and you build the viewer
  around them: the toolbar, virtualization for long documents, search, zoom.
- **pdf.js' own viewer**, embedded in an iframe or wired up from `pdfjs-dist/web`. It
  has every feature, but its UI and state live outside React, so restyling it or driving
  it from your components is hard.

This library sits in between. You get a complete viewer in one component, and every
part of it is a React component or hook you can replace, restyle, or use on its own.
The state lives in hooks, so your components can read and drive the viewer directly.
It stays small too: a viewer with the full UI is 25.4 kB gzipped up front, with pdf.js
loaded on demand (see [Entry points](#entry-points)). Coming from pdf.js or react-pdf?
See [Migrating](#migrating-from-pdfjs-pdfviewer).

## Getting started

You'll need `react` and `react-dom` 19+ and `pdfjs-dist` 6.x (tested on 6.0 through 6.5).

```sh
npm install @brandenco/react-pdfjs-viewer pdfjs-dist
```

**Browsers:** Baseline 2023 (Chrome and Edge 120, Firefox 117, Safari 17.2), set by the
CSS nesting in both stylesheets. Newer features degrade:

- Without the CSS Custom Highlight API (Firefox before 140), search matches are wrapped
  in `<mark class="rpv-mark">` elements instead. They look the same.
- Without `light-dark()`, the `ui.css` colors follow the OS dark mode setting
  (`prefers-color-scheme`) instead of the page's `color-scheme`.
- Where the Fullscreen API is unavailable (iPhone Safari, iframes without
  `allow="fullscreen"`), `useFullscreen().isSupported` is `false` and the UI hides its
  full screen button.

pdf.js has its own browser requirements; check them for your `pdfjs-dist` version.

### The complete viewer

```tsx
import { PdfViewer } from "@brandenco/react-pdfjs-viewer/ui";
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url"; // see "pdf.js worker" below

import "@brandenco/react-pdfjs-viewer/ui.css"; // once, anywhere in your app; see "Styling"

<div style={{ height: 800 }}>
  <PdfViewer src="/file.pdf" workerSrc={workerSrc} />
</div>;
```

The viewer fills its container, so give the container a height. Its props are listed
under [Provider props](#provider-props).

### Headless

Headless means `core.css`, not `ui.css`: `core.css` has only what the pages need to work,
and you style everything else. Render `<PdfPages>` inside `<PdfViewerProvider>` and read
the viewer's state with hooks:

```tsx
import {
  PdfPages,
  PdfViewerProvider,
  usePageNavigation,
} from "@brandenco/react-pdfjs-viewer/headless";
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";

import "@brandenco/react-pdfjs-viewer/core.css"; // not ui.css

function PageIndicator() {
  const { currentPage, numPages } = usePageNavigation();
  return (
    <p>
      Page {currentPage} of {numPages}
    </p>
  );
}

export function Viewer({ src }: { src: string }) {
  return (
    <PdfViewerProvider src={src} workerSrc={workerSrc}>
      <PageIndicator />
      <div style={{ height: 800 }}>
        <PdfPages />
      </div>
    </PdfViewerProvider>
  );
}
```

`<PdfPages>` is the scroll container, so it needs a parent with a height too (see
[Layout](#layout)). [`Headless.tsx`](example/src/examples/Headless.tsx) adds thumbnails
and a toolbar.

### pdf.js worker

pdf.js parses documents in a web worker, and your bundler has to serve the worker
script. Pass its URL as `workerSrc`:

```tsx
// Vite
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";
// webpack 5, Next.js, Rspack, Parcel
const workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
// Or a copy you host yourself (it must match your pdfjs-dist version)
const workerSrc = "/pdf.worker.min.mjs";
```

`workerSrc` sets pdf.js' global `GlobalWorkerOptions.workerSrc`, so if you already set
that yourself, you can leave it out. To share one worker across several documents, pass
a `PDFWorker` as `documentOptions={{ worker }}`.

### pdf.js assets

Some documents need data files that pdf.js fetches while rendering: CMaps, standard
fonts, image decoders and a color profile. They ship in `pdfjs-dist`, but neither pdf.js
nor this library serves them, and the viewer doesn't set their URLs. Without them, text
or images in those documents can render wrong or not at all, and pdf.js logs a warning.
Serve the folders yourself and pass their URLs in `documentOptions`:

| Option                | Folder in `pdfjs-dist` | Used for                                                                 |
| --------------------- | ---------------------- | ------------------------------------------------------------------------ |
| `cMapUrl`             | `cmaps/`               | Text in fonts with predefined CMaps, mostly Chinese, Japanese and Korean |
| `standardFontDataUrl` | `standard_fonts/`      | The 14 standard fonts (Helvetica, Times, …) when they aren't embedded    |
| `wasmUrl`             | `wasm/`                | JPEG 2000 and JBIG2 image decoders, color management                     |
| `iccUrl`              | `iccs/`                | The CMYK color profile                                                   |

```tsx
import type { PdfViewerProviderProps } from "@brandenco/react-pdfjs-viewer/headless";

// The four folders, copied from node_modules/pdfjs-dist at build time. Absolute, because
// the worker resolves relative URLs against its own script's URL.
const assets = new URL("/pdfjs/", window.location.href).href;

const documentOptions: PdfViewerProviderProps["documentOptions"] = {
  cMapUrl: `${assets}cmaps/`,
  iccUrl: `${assets}iccs/`,
  standardFontDataUrl: `${assets}standard_fonts/`,
  wasmUrl: `${assets}wasm/`,
};

<PdfViewer src="/file.pdf" workerSrc={workerSrc} documentOptions={documentOptions} />;
```

- Each URL needs its trailing slash.
- The files must match your `pdfjs-dist` version, like the worker. Copy them in your
  build rather than committing them, and put the version in the path if you cache them
  long-term.
- `window` isn't defined during server rendering, so build the URL in client-only code,
  or from your site's origin.

For untrusted documents: the viewer never runs a document's JavaScript, and XFA forms
stay off unless you set `enableXfa: true`.

### Entry points

| Import                                   | What's in it                                                                            |
| ---------------------------------------- | --------------------------------------------------------------------------------------- |
| `@brandenco/react-pdfjs-viewer/headless` | The provider, the store, every hook, and the primitives `PdfPages` and `PdfThumbnails`. |
| `@brandenco/react-pdfjs-viewer/ui`       | The opinionated components: `PdfViewer`, the toolbar and its buttons, the sidebar.      |
| `@brandenco/react-pdfjs-viewer`          | Both of the above.                                                                      |
| `@brandenco/react-pdfjs-viewer/core.css` | The styles the viewer needs to work.                                                    |
| `@brandenco/react-pdfjs-viewer/ui.css`   | `core.css` plus the default look.                                                       |

None of the JavaScript imports CSS. You import one of the two stylesheets yourself (see
[Styling](#styling)).

Production bundlers drop any JavaScript you don't use, whichever entry point you import
from. Dev servers don't tree-shake, though, so prefer the `/headless` and `/ui` subpaths
to keep them from loading UI code you aren't using.

Here's how much JavaScript loads up front, minified and gzipped (checked by
`pnpm test:bundle`). pdf.js, a peer dependency, and the search code load the first time
they're needed.

| You use                   | JS      |
| ------------------------- | ------- |
| The provider and one hook | 5.9 kB  |
| `PdfPages` and a hook     | 14.4 kB |
| `<PdfViewer>`             | 25.4 kB |

### Examples

The [example app](example/) has one file per use case. Run it with `pnpm example` (see
[CONTRIBUTING.md](CONTRIBUTING.md)). It opens a generated sample document, and you can
open your own PDF from there.

| Example                                                    | Shows                                                                        |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [Complete viewer](example/src/examples/CompleteViewer.tsx) | `<PdfViewer>` and its props.                                                 |
| [Composed viewer](example/src/examples/ComposedViewer.tsx) | `<PdfViewer>` assembled by hand from its pieces, with your own sidebar.      |
| [Custom toolbar](example/src/examples/CustomToolbar.tsx)   | Your own toolbar from the built-in parts and `ToolbarButton`.                |
| [Headless](example/src/examples/Headless.tsx)              | Hooks and rendering primitives only, with your own UI.                       |
| [Custom controls](example/src/examples/CustomControls.tsx) | `usePageField`, `useSearchField` and `useFindShortcut` on your inputs.       |
| [Page overlay](example/src/examples/PageOverlay.tsx)       | Drawing bounding boxes with your own cursor mode and page layer.             |
| [Document data](example/src/examples/DocumentData.tsx)     | Properties, permissions, your own document data, an outline tree, the store. |

## Provider props

`<PdfViewerProvider>` takes these, and so does `<PdfViewer>`, which renders one. The
**Read** column says when a change takes effect:

- **load**: read each time a document starts loading, so a new value applies from the
  next `src`. Change it along with `src` to open the new document where it says.
- **once**: read when the provider mounts. After that it's the user's choice, and it
  stays as it is when another document loads.
- **live**: applies right away.

| Prop                 | Type                                                  | Default        | Read | What it does                                                                                               |
| -------------------- | ----------------------------------------------------- | -------------- | ---- | ---------------------------------------------------------------------------------------------------------- |
| `src`                | `string \| URL \| Uint8Array \| ArrayBuffer \| null`  |                | live | The document. A new value (by identity) loads a new document.                                              |
| `workerSrc`          | `string`                                              |                | live | URL of the pdf.js worker. A new value reloads. See [pdf.js worker](#pdfjs-worker).                         |
| `documentOptions`    | pdf.js `DocumentInitParameters` without `url`, `data` |                | load | Passed to `getDocument()`: `password`, `httpHeaders`, `worker`, [asset URLs](#pdfjs-assets), …             |
| `filename`           | `string`                                              | from the URL   | live | Download filename. Falls back to the URL's filename, then `document.pdf`.                                  |
| `initialScale`       | `number \| "page-width" \| "page-fit"`                | `"page-fit"`   | load | Starting zoom. 1 is 100% (see [Scale units](#scale-units)).                                                |
| `initialPage`        | `number`                                              | `1`            | load | 1-based starting page.                                                                                     |
| `initialSidebarOpen` | `boolean`                                             | `false`        | once | Whether the sidebar starts open.                                                                           |
| `initialSidebarView` | `"thumbnails" \| "outline"`                           | `"thumbnails"` | once | What the sidebar shows first.                                                                              |
| `initialCursorMode`  | `"text" \| "hand" \| string`                          | `"text"`       | once | Starting cursor mode. Any string is allowed (see [Page overlays](#page-overlays-and-custom-cursor-modes)). |
| `minScale`           | `number`                                              | `0.25`         | once | Smallest zoom.                                                                                             |
| `maxScale`           | `number`                                              | `5`            | once | Largest zoom.                                                                                              |
| `labels`             | `Partial<PdfViewerLabels>`                            | English        | live | The viewer's text. See [Translating the viewer](#translating-the-viewer).                                  |
| `onDocumentLoad`     | `(document: PDFDocumentProxy) => void`                |                | live | Called when a document has loaded.                                                                         |
| `onError`            | `(error: Error) => void`                              |                | live | Called when a document fails to load. See [Errors](#errors).                                               |
| `onActionError`      | `(error: Error, action: PdfViewerAction) => void`     | `reportError`  | live | Called when a search, outline jump, print, download or full screen fails.                                  |

`<PdfViewer>` adds:

| Prop             | Type            | Default | What it does                                                                    |
| ---------------- | --------------- | ------- | ------------------------------------------------------------------------------- |
| `className`      | `string`        |         | Added to the viewer frame (`rpv-viewer`).                                       |
| `style`          | `CSSProperties` |         | Set on the viewer frame.                                                        |
| `toolbar`        | `ReactNode`     |         | Replaces the default toolbar. It's inside the provider, so hooks work.          |
| `pagesProps`     | `PdfPagesProps` |         | Passed to its `<PdfPages>` (see [Rendering primitives](#rendering-primitives)). |
| `thumbnailWidth` | `number`        | `120`   | Thumbnail image width, in px.                                                   |

[`CompleteViewer.tsx`](example/src/examples/CompleteViewer.tsx) uses most of them.

### Translating the viewer

Every text the viewer sets, such as accessible names, the loading and error messages and
the search result count, can be replaced with the `labels` prop. Pass only what you
change; the rest stays English. Texts that include values are functions, so you can
order the words and pluralize:

```tsx
const labels: Partial<PdfViewerLabels> = {
  document: "Dokument",
  thumbnail: ({ label, pageNumber }) =>
    label === String(pageNumber) ? `Seite ${label}` : `Seite ${label} (${pageNumber})`,
  searchCount: ({ current, total, isSearching }) =>
    total === 0 ? "Keine Treffer" : `${current ?? "–"} von ${total}${isSearching ? "+" : ""}`,
};

<PdfViewer src="/file.pdf" labels={labels} />;
```

Define the object outside your component (or with `useMemo`), since a new one re-renders
every component that reads it. The `PdfViewerLabels` type lists every key. The English
defaults are exported as `defaultLabels` (headless components and hooks) and
`defaultUiLabels` (the UI components).

## Styling

Import one stylesheet, once, in your app's entry point or a global CSS file:

| Stylesheet                               | Use it when                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------------- |
| `@brandenco/react-pdfjs-viewer/ui.css`   | You use the UI components and want the default look. Includes `core.css`.                   |
| `@brandenco/react-pdfjs-viewer/core.css` | You style everything yourself, either headless or restyling the UI components from scratch. |

`core.css` contains only what the viewer needs to work: page layout for virtualization,
a white page background (so pages that haven't rendered yet aren't see-through),
the selectable text and link layers, search highlights, and the thumbnail list's layout,
with an outline on the current page's thumbnail and a focus ring for keyboard users
(both in `--rpv-accent`, or the text color if it's unset).
If you import neither file, `<PdfPages>` logs a warning.

### Overriding the styles

Every rule is in a cascade layer (`rpv.core` and `rpv.ui`), and every selector is wrapped
in `:where()`, so it has zero specificity. That means your styles win:

- Plain CSS outside any layer always beats ours, whatever its specificity.
- If your CSS is in layers, put ours below yours. With Tailwind v4, for example, import
  ours into its `components` layer so utility classes override it:

  ```css
  @import "tailwindcss";
  @import "@brandenco/react-pdfjs-viewer/ui.css" layer(components);
  ```

- Even in the same layer, any selector you write beats our zero-specificity rules.

Because your rules always win, don't override the layout properties listed under
[Layout](#layout).

### Theming

Set the `--rpv-*` custom properties on the viewer or any ancestor, including `:root`.
The `ui.css` defaults use `light-dark()`, so they follow the page's `color-scheme`.

| Token                                                                    | Stylesheet | Controls                                        |
| ------------------------------------------------------------------------ | ---------- | ----------------------------------------------- |
| `--rpv-accent`                                                           | core, ui   | Accent color; the current and focused thumbnail |
| `--rpv-page-background`                                                  | core       | Page color, shown until a page renders          |
| `--rpv-highlight`, `--rpv-highlight-active`, `--rpv-highlight-underline` | core       | Search highlights                               |
| `--rpv-selection`                                                        | core       | Text selection                                  |
| `--rpv-background`                                                       | ui         | Behind the pages                                |
| `--rpv-surface`, `--rpv-surface-muted`, `--rpv-surface-active`           | ui         | Toolbar, sidebar, button states                 |
| `--rpv-text`, `--rpv-text-muted`                                         | ui         | Text colors                                     |
| `--rpv-border`, `--rpv-radius`                                           | ui         | Borders, rounding                               |
| `--rpv-duration`                                                         | ui         | Transition length                               |
| `--rpv-page-shadow`                                                      | ui         | Shadow around the pages                         |

### `className` and `style`

Every component accepts both on its root element. Your class is added alongside ours
rather than replacing it. That means style helpers that return both work directly, like
StyleX: `<PdfToolbar {...stylex.props(styles.toolbar)} />`.

## Composing your own viewer

Everything inside `<PdfViewer>` is exported, so you can put it together yourself and
change what you need. See [`ComposedViewer.tsx`](example/src/examples/ComposedViewer.tsx).

| Component                         | Entry      | What it is                                                              |
| --------------------------------- | ---------- | ----------------------------------------------------------------------- |
| `PdfViewerProvider`               | `headless` | Loads the document and holds the state every other piece reads.         |
| `PdfPages`                        | `headless` | The virtualized, scrollable page list.                                  |
| `PdfThumbnails`                   | `headless` | The virtualized thumbnail list.                                         |
| `PdfViewer`                       | `ui`       | All of the below, assembled.                                            |
| `PdfViewerShell`, `PdfViewerBody` | `ui`       | The frame (with the Cmd/Ctrl+F shortcut) and the row under the toolbar. |
| `PdfToolbar`                      | `ui`       | The default toolbar.                                                    |
| `PdfSidebar`                      | `ui`       | The sliding sidebar.                                                    |
| `PdfSidebarViewSwitch`            | `ui`       | Tabs between thumbnails and outline.                                    |
| `PdfOutline`                      | `ui`       | The document outline as a tree.                                         |
| `PdfSearchBar`                    | `ui`       | The search bar.                                                         |

You don't need to wire anything together with props. The pieces share state through the
provider, so the toolbar's search button opens the search bar on its own.
`PdfViewerShell` adds the frame and the Cmd/Ctrl+F shortcut, and links the toolbar to the
sidebar and search bar with `aria-controls`. The pieces still work without it; lay them
out with your own CSS.

### Replacing the toolbar

Pass your own to `<PdfViewer toolbar={…}>`, or build one from the parts the default
toolbar uses:

- `SidebarToggleButton`, `PageControls`, `ZoomControls`, `CursorModeSwitch`,
  `SearchToggleButton`
- `RotateButton`, `FullscreenButton`, `PrintButton`, `DownloadButton`
- `MoreActionsMenu`, which puts rotate, full screen, print and download in a menu. The
  default toolbar switches to it below 760px wide.
- `ToolbarButton`, for buttons of your own

They're all built on the public hooks. See
[`CustomToolbar.tsx`](example/src/examples/CustomToolbar.tsx).

### Sidebar views

`<PdfViewer>` shows thumbnails, and an outline tab for documents that have one. In your
own sidebar, render `<PdfThumbnails>` or `<PdfOutline>` based on `useSidebar().view`, and
use `<PdfSidebarViewSwitch>` to switch between them.
[`ComposedViewer.tsx`](example/src/examples/ComposedViewer.tsx) does this too.

## Headless hooks

Use the hooks inside `<PdfViewerProvider>`. Each one only subscribes to the state it
returns, so your component re-renders only when that state changes. Actions like
`goToPage` and `zoomIn` keep the same identity across renders, so they're safe to pass to
`onClick` or list as effect dependencies.

| Hook                                              | Purpose                                                 |
| ------------------------------------------------- | ------------------------------------------------------- |
| [`usePdfDocument`](#usepdfdocument)               | Load status, error, page count and the pdf.js document. |
| [`usePageNavigation`](#usepagenavigation)         | Current page and moving between pages.                  |
| [`useZoom`](#usezoom)                             | Scale, fit modes, zooming in and out.                   |
| [`useRotation`](#userotation)                     | Rotating every page.                                    |
| [`useCursorMode`](#usecursormode)                 | Text selection, hand tool, or your own mode.            |
| [`useSidebar`](#usesidebar)                       | Sidebar open state and view.                            |
| [`useSearch`](#usesearch)                         | Searching, matches, and the search bar's open state.    |
| [`useOutline`](#useoutline)                       | The document outline and the current entry.             |
| [`useOutlineEntry`](#useoutlineentry)             | One entry's state, for your own outline tree.           |
| [`usePageLabels`](#usepagelabels)                 | Page labels ("iv", "A-1") and page numbers.             |
| [`useDocumentProperties`](#usedocumentproperties) | Title, author, dates, permissions and other metadata.   |
| [`useDocumentData`](#usedocumentdata)             | Your own data, read once per document.                  |
| [`usePageField`](#usepagefield)                   | Props for your own page number input.                   |
| [`useSearchField`](#usesearchfield)               | Props for your own search input.                        |
| [`useFindShortcut`](#usefindshortcut)             | Cmd/Ctrl+F opens your search instead of the browser's.  |
| [`useDownload`](#usedownload)                     | Downloading the document.                               |
| [`usePrint`](#useprint)                           | Printing, with progress.                                |
| [`useFullscreen`](#usefullscreen)                 | Showing an element full screen.                         |
| [`usePdfViewerState`](#usepdfviewerstate)         | Any slice of the viewer state.                          |
| [`usePdfViewerStore`](#usepdfviewerstore)         | The store itself, for imperative access.                |

The outline, page labels, properties and permissions are read from the document the
first time something asks for them. That happens once per document, and every
component shares the result.

### Scale units

A `scale` of 1 is 100%: the page at its real size, 96/72 CSS px per PDF point (a point
is 1/72 inch, a CSS px 1/96 inch). That's the same as pdf.js' own
`PDFViewer.currentScale`, so a scale from pdf.js needs no conversion. It's not 1 CSS px
per point. To convert PDF points to CSS px, multiply by `scale * 96 / 72`; in a
[page overlay](#page-overlays-and-custom-cursor-modes), `page.scale` is that product
already, times the page's `UserUnit` if it has one.

### Document and view

#### `usePdfDocument`

`usePdfDocument()` returns `status` (`"idle" | "loading" | "ready" | "error"`), `error`,
`numPages`, and `document`, the pdf.js `PDFDocumentProxy` (see
[Using pdf.js directly](#using-pdfjs-directly)).

#### `usePageNavigation`

`usePageNavigation()` returns `currentPage`, `numPages`, `canGoPrevious`, `canGoNext`,
`goToPage(n)`, `nextPage`, `previousPage`, `firstPage`, `lastPage`, and
`goToDestination(dest)` for named or explicit destinations.

#### `useZoom`

`useZoom()` returns `scale`, `mode` (`"page-fit" | "page-width" | "custom"`), `minScale`,
`maxScale`, `canZoomIn`, `canZoomOut`, `setScale(scale)`, `zoomIn`, `zoomOut` and
`zoomTo("page-fit" | "page-width")`. A fit mode is re-applied whenever the viewport
resizes.

#### `useRotation`

`useRotation()` returns `rotation` (0, 90, 180 or 270), `setRotation(degrees)`,
`rotateClockwise` and `rotateCounterClockwise`.

#### `useCursorMode`

`useCursorMode()` returns `mode` (`"text"`, `"hand"` or your own), `setMode` and
`toggle`.

#### `useSidebar`

`useSidebar()` returns `isOpen`, `setOpen`, `toggle`, `view`
(`"thumbnails" | "outline"`) and `setView`.

### Search

#### `useSearch`

`useSearch()` returns `query`, `options`, `status` (`"idle" | "searching" | "done"`),
`matches`, `activeIndex`, `pagesSearched`,
`search(query, { caseSensitive, wholeWord, matchDiacritics })`, `next`, `previous`,
`setActiveMatch(index)` and `clear`. It also holds the search bar's `isOpen`, `setOpen`
and `toggleOpen`.

### Document data

#### `useOutline`

`useOutline()` returns `status`, `items` (nested), `goToItem(item)`, `currentItem` and
`currentPath` (the current entry's ancestors, outermost first).

#### `useOutlineEntry`

`useOutlineEntry(outline, item)` gives one entry of your own outline tree its state:
`hasChildren`, `isExpanded`, `setExpanded`, `toggle`, `isCurrent`, `containsCurrent` (a
collapsed parent of the current entry), `canNavigate` and `select()`.

#### `usePageLabels`

`usePageLabels()` returns `labels` (or `null` if the document has none),
`labelOf(pageNumber)` and `pageNumberOf(label)`.

#### `useDocumentProperties`

`useDocumentProperties()` returns `{ status, data, error }`. `data` has the title,
author, subject, dates, producer, `permissions`, `pageLabels`, the raw `info` and the XMP
`metadata`.

#### `useDocumentData`

`useDocumentData(load)` runs `load(document)` once per document and shares the result as
`{ status, data, error }`, the same way `useOutline` does. Define `load` at module level,
because the function itself is the cache key.
[`DocumentData.tsx`](example/src/examples/DocumentData.tsx) shows this.

### Building your own controls

These hooks hold the default UI's interaction logic. They return props you spread onto
your own elements, so your controls behave the same way the built-in ones do. See
[`CustomControls.tsx`](example/src/examples/CustomControls.tsx).

#### `usePageField`

`usePageField()` is for a page number input. It handles page labels, typing, Enter and
Escape, and IME input. It returns `inputProps`, `currentPage`, `numPages`, `hasLabels`
and `countLabel` ("of 40").

#### `useSearchField`

`useSearchField({ debounce, announceDelay, onEscape })` is for a search input: search as
you type (after `debounce`, 250 ms by default), Enter / Shift+Enter to step through
results, Escape to close. It also shows searches your app starts with
`useSearch().search()`. It returns `inputProps`, `countLabel`, `spokenCountLabel`
("Result 3 of 12"), `announcement` for an `aria-live` region, and `search` (what
`useSearch()` returns). The announcement is filled in once the search finishes and the
user has stopped typing for `announceDelay` (500 ms by default).

The counts come from the provider's `labels` (see
[Translating the viewer](#translating-the-viewer)).

#### `useFindShortcut`

`useFindShortcut(ref, onFind?)` makes Cmd/Ctrl+F inside `ref` call `onFind` instead of
opening the browser's find bar. By default it opens the search bar. Only the plain
shortcut: Shift and Alt combinations are left to the browser and your app.

### Actions

#### `useDownload`

`useDownload()` returns `download(filename?)`, `canDownload` and `isDownloading`.

#### `usePrint`

`usePrint()` returns `print({ dpi, ignorePermissions })`, `cancel`, `canPrint`,
`isPrinting` and `progress` (`{ pagesRendered, pageCount }`). See
[Printing and permissions](#printing-and-permissions).

#### `useFullscreen`

`useFullscreen(ref)` returns `isFullscreen`, `isSupported`, `enter`, `exit` and `toggle`,
for the element in `ref`. Fit zoom modes re-fit when it changes.

### State and store

#### `usePdfViewerState`

`usePdfViewerState(selector)` subscribes to any slice of `ViewerState`. The selector has
to return existing values rather than build new objects.

#### `usePdfViewerStore`

`usePdfViewerStore()` returns the `PdfViewerStore` itself. Every action is a method on
it, for example `store.goToPage(5)` and `store.setRotation(90)`, along with
`store.getState()` and `store.subscribe()`.

## Rendering primitives

`<PdfPages>` is the scrollable, virtualized page list: the canvas, selectable text,
search highlights and clickable links. `<PdfThumbnails>` is the virtualized thumbnail
list. Both only style their layout (plus the current thumbnail's outline and a focus
ring), and both take `className` and `style`.

`<PdfPages>` props:

| Prop                               | What it does                                                                                                                 |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `gap`                              | Space between and around pages, in px. Default 16.                                                                           |
| `overscan`                         | How far past the viewport to render pages, as a fraction of its height. Default 0.5.                                         |
| `renderDelay`                      | How long a page has to stay in view before it renders, in ms. Default 60.                                                    |
| `zoomRenderDelay`                  | How long to wait after a zoom step before re-rendering at the new scale, in ms. Default 200.                                 |
| `maxCanvasPixels`                  | Maximum pixels per page canvas (default 4096 × 4096). Past it, the visible part is redrawn at full resolution to stay sharp. |
| `annotations`                      | `false` skips the link layer.                                                                                                |
| `externalLinkTarget`               | Where external links open. Default `"_blank"`.                                                                               |
| `loadingFallback`, `errorFallback` | What to show while loading or after an error.                                                                                |
| `renderPageOverlay`                | Your own layer on each page. See [Page overlays](#page-overlays-and-custom-cursor-modes).                                    |

`<PdfThumbnails>` props:

| Prop                                   | What it does                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `width`                                | Thumbnail image width, in px, or `"auto"` to fill the list inside its padding and follow it as it resizes (for a resizable sidebar). Default 120. |
| `gap`                                  | Space between thumbnails, in px. Default 16.                                                                                                      |
| `overscan`, `renderDelay`              | As for `<PdfPages>`. Defaults 1 and 120.                                                                                                          |
| `thumbnailClassName`, `thumbnailStyle` | Added to each thumbnail button. Pass a function of `{ isCurrent, pageNumber }` to style by state, e.g. the current page with Tailwind.            |

Rendered thumbnails are cached by width, so with `width="auto"` resizing the list
re-renders the visible thumbnails once the width stays put for `renderDelay`. Give the
list some padding, so the current-page outline and the focus ring aren't cut off.

### Layout

`<PdfPages>` and `<PdfThumbnails>` are their own scroll containers. `core.css` gives them
`overflow: auto`, `contain: strict` and `block-size: 100%`, and positions every page
absolutely inside a list as tall as the whole document. So:

- **Give them a definite height.** Either a parent with a height, or `flex: 1` plus
  `min-height: 0` in a flex column. With `contain: strict`, they don't grow to fit their
  content, so without a height they collapse to nothing.
- **Don't change their `display` or `overflow`.** Making `.rpv-pages` a flex container
  (to center short documents, say) lets the inner list shrink to the viewport. The
  scrollbar then only covers the pages mounted so far and keeps growing as you scroll,
  which breaks virtualization. The same goes for `.rpv-thumbnails`.

## Page overlays and custom cursor modes

`renderPageOverlay` renders a layer of your own on every mounted page, above the canvas,
text and links. Use it for bounding boxes, highlights, or a drawing surface.

The overlay gets a box the size of the page that follows zoom and rotation, plus helpers
to convert between PDF coordinates and screen pixels: `toViewportRect`, `toPdfRect`,
`toViewportPoint` and `toPdfPoint`. Store your positions in PDF units and they'll stay
correct through zooming and rotating. Outside an overlay, `createPageTransform(geometry,
scale, rotation)` builds the same helpers from a page's entry in
`usePdfViewerState((state) => state.pageGeometries)`.

The overlay ignores pointer events, so text selection and links keep working beneath
it. Set `pointer-events: auto` on anything that should take input. The hand tool never
pans when you drag inside an overlay.

`setMode` accepts any string, so your app can add its own cursor mode, such as
`"draw"`. The viewer doesn't give it any behavior. It just sets `data-cursor="draw"` on
the page list so you can style it, and your overlay handles the input.

A couple of things to know:

- Pass a stable function (wrap it in `useCallback`), since the pages are memoized.
- The viewer's hooks work inside overlays.

[`PageOverlay.tsx`](example/src/examples/PageOverlay.tsx) draws boxes that follow zoom
and rotation.

## Errors

A document that fails to load goes to the provider's `onError`, and `<PdfPages>` shows
its `errorFallback`. Actions the library starts itself can fail too: a search from
`useSearchField`, an outline entry's `select()`, and the UI's print, download and full
screen controls. Those go to `onActionError(error, action)`, where `action` is
`"search"`, `"outline"`, `"print"`, `"download"` or `"fullscreen"`, so you can send them
to your own logger. Without it, they go to the global `reportError`, like an uncaught
error.

## Migrating from pdf.js `PDFViewer`

| pdf.js                                            | This library                                                                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `PDFViewer.currentScale`, `scalechanging`         | `useZoom().scale` and `setScale`, in the same units ([Scale units](#scale-units))                                      |
| `currentScaleValue = "page-fit"`                  | `useZoom().zoomTo("page-fit")`, or `initialScale="page-fit"`                                                           |
| `currentPageNumber`, `pagechanging`               | `usePageNavigation()`                                                                                                  |
| `pagesRotation`                                   | `useRotation()`                                                                                                        |
| `PDFFindController`, `updatefindmatchescount`     | `useSearch()`: `matches`, `activeIndex`, `pagesSearched`                                                               |
| `PDFLinkService`                                  | Built into `<PdfPages>` (`annotations`, `externalLinkTarget`); `goToDestination`                                       |
| `PDFThumbnailViewer`                              | `<PdfThumbnails>`                                                                                                      |
| Text layer, annotation layer                      | Built into `<PdfPages>`, styled by `core.css`. Links only: form fields are drawn on the canvas but aren't interactive. |
| `spreadMode`, `scrollMode`                        | Not supported. Pages are always one vertical column.                                                                   |
| `getDocument()` options (`cMapUrl`, `wasmUrl`, …) | `documentOptions`, the same object ([pdf.js assets](#pdfjs-assets))                                                    |
| `PDFViewer` container CSS (`pdf_viewer.css`)      | `core.css`                                                                                                             |

Coming from pdf.js, you don't need any scale conversion: a scale of 1 means the same
thing in both.

From [`react-pdf`](https://github.com/wojtekmaj/react-pdf): `<Document file>` becomes
`<PdfViewerProvider src>`, and `<Page>` for every page becomes one `<PdfPages>`, which
virtualizes them. For a single-page view, see
[Your own page renderer](#your-own-page-renderer).

## Advanced: pdf.js and the store

### Using pdf.js directly

`usePdfDocument().document` is the pdf.js `PDFDocumentProxy`. Use it for anything this
library doesn't wrap, like `getPage`, `getAttachments` or `saveDocument`.

### Printing and permissions

pdf.js doesn't enforce a document's permissions, but this library does respect the
print permission. If a document disallows printing, `usePrint().canPrint` is `false` and
`print()` rejects with an error, unless you call `print({ ignorePermissions: true })`.
The other permissions are reported by `useDocumentProperties()`, and it's up to you to
act on them.

### Your own page renderer

Navigation, search and fit-to-page zoom all scroll through a `PageScroller`.
`<PdfPages>` registers one. If you write your own renderer, such as a single-page view:

1. Implement `PageScroller` and register it with `store.attachScroller(scroller)`.
2. Call `store.reportCurrentPage(n)` as the user scrolls.
3. Call `store.reportViewportResize()` when the viewport resizes.

## Stable selectors

These class names and state attributes are public API. Anything else in the markup
might change.

| Element                                 | Class                                        | State                                            |
| --------------------------------------- | -------------------------------------------- | ------------------------------------------------ |
| Viewer frame (`PdfViewerShell`)         | `rpv-viewer`                                 |                                                  |
| Row under the toolbar (`PdfViewerBody`) | `rpv-viewer-body`                            |                                                  |
| Page list (`PdfPages`)                  | `rpv-pages`                                  | `data-cursor="<mode>"`, `data-dragging`          |
| One page                                | `rpv-page`                                   | `data-page-number`                               |
| Your overlay on a page                  | `rpv-page-overlay`                           |                                                  |
| Loading / error message                 | `rpv-status`                                 |                                                  |
| Thumbnail list (`PdfThumbnails`)        | `rpv-thumbnails`                             |                                                  |
| One thumbnail (button)                  | `rpv-thumbnail`                              | `data-current`                                   |
| Thumbnail image / label                 | `rpv-thumbnail-image`, `rpv-thumbnail-label` |                                                  |
| Toolbar                                 | `rpv-toolbar`                                |                                                  |
| Toolbar group / separator               | `rpv-toolbar-group`, `rpv-toolbar-separator` |                                                  |
| Any toolbar button                      | `rpv-button`                                 | `aria-disabled`, `aria-pressed`, `aria-expanded` |
| Page field and its buttons              | `rpv-page-controls`                          |                                                  |
| Zoom buttons and select                 | `rpv-zoom-controls`                          |                                                  |
| Cursor mode switch                      | `rpv-segmented`                              |                                                  |
| Search bar                              | `rpv-search-bar`                             |                                                  |
| Sidebar                                 | `rpv-sidebar`                                | `data-open`                                      |
| Sidebar view tabs                       | `rpv-sidebar-views`                          |                                                  |
| Outline                                 | `rpv-outline`                                |                                                  |
| One outline row                         | `rpv-outline-row`                            | `data-current`, `data-contains-current`          |
| Outline entry title / chevron           | `rpv-outline-title`, `rpv-outline-toggle`    | `aria-expanded`, `aria-current="location"`       |

## Versioning

Until 1.0, a minor release (0.2 → 0.3) may break things, including the hooks, props and
stable selectors above. Patch releases (0.2.0 → 0.2.1) don't. Pin a minor version
(`^0.2.0` does this below 1.0) and check what changed before upgrading. 0.2.0, for
example, changed `initialScale` and `initialPage` to apply on every load.

## Contributing

Development setup, scripts and tests are in [CONTRIBUTING.md](CONTRIBUTING.md).
