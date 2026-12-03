// The text the viewer sets: accessible names, status messages and counts. Apps that
// localize pass their own through `<PdfViewerProvider labels>`; anything they leave out
// falls back to the English defaults below.

/** What a search result count is built from. */
export interface SearchCountInfo {
  /** 1-based position of the active match, or `null` while none is active. */
  current: number | null;
  /** Matches found so far. */
  total: number;
  /** Whether pages are still being scanned, so `total` may still grow. */
  isSearching: boolean;
}

/** Text set by the headless components and hooks (`/headless`). */
export interface PdfViewerHeadlessLabels {
  /** `<PdfPages>`' accessible name. Default "Document". */
  document: string;
  /** Each page's accessible name. Default "Page 3". */
  page: (info: { pageNumber: number }) => string;
  /** `<PdfPages>`' default loading message. Default "Loading document…". */
  loading: string;
  /** `<PdfPages>`' default error message. Default "This document couldn’t be opened. …". */
  loadError: (info: { error: Error }) => string;
  /** Name for a link that covers no text on the page. Default "Link". */
  unnamedLink: string;
  /** `<PdfThumbnails>`' accessible name. Default "Page thumbnails". */
  thumbnails: string;
  /**
   * Each thumbnail's accessible name. `label` is the page label, or the page number as a
   * string when the document has none. Default "Page 3", or "Page iv (4)" with labels.
   */
  thumbnail: (info: { label: string; pageNumber: number }) => string;
  /**
   * `useSearchField().countLabel`, the short count shown next to the field. Called only
   * while there's a query. Default "3 / 12", "3 / 12+" while searching, "No results".
   */
  searchCount: (info: SearchCountInfo) => string;
  /**
   * `useSearchField().spokenCountLabel` and `announcement`, the count as a sentence for
   * screen readers. Default "Result 3 of 12, still searching", "12 results", "No results".
   */
  searchCountSpoken: (info: SearchCountInfo) => string;
  /**
   * `usePageField().countLabel`, shown next to the page field. Default "of 40", or
   * "(3 of 40)" when the field shows page labels.
   */
  pageCount: (info: { pageNumber: number; pageCount: number; hasLabels: boolean }) => string;
}

/** Text set by the UI components (`/ui`). Their English defaults are `defaultUiLabels`. */
export interface PdfViewerUiLabels {
  sidebar: string;
  previousPage: string;
  nextPage: string;
  pageNumber: string;
  zoomIn: string;
  zoomOut: string;
  zoom: string;
  fitPage: string;
  fitWidth: string;
  /** A zoom level in the zoom select, from the scale as a percentage. Default "150%". */
  zoomLevel: (info: { percent: number }) => string;
  cursorMode: string;
  textSelection: string;
  handTool: string;
  search: string;
  rotateClockwise: string;
  fullscreen: string;
  exitFullscreen: string;
  print: string;
  /** The print button's name while pages render. Default "Preparing to print: page 3 of 40". */
  printProgress: (info: { pagesRendered: number; pageCount: number }) => string;
  download: string;
  moreActions: string;
  /** The search field's accessible name and placeholder. */
  findInDocument: string;
  previousMatch: string;
  nextMatch: string;
  closeSearch: string;
  sidebarView: string;
  thumbnailsView: string;
  outlineView: string;
  /** `<PdfOutline>`'s accessible name. */
  outline: string;
  outlineEmpty: string;
  /** The expand / collapse button of an outline entry. Default "Subsections of Chapter 1". */
  outlineSubsections: (info: { title: string }) => string;
}

/** Every text the viewer sets. Pass any subset to `<PdfViewerProvider labels>`. */
export type PdfViewerLabels = PdfViewerHeadlessLabels & PdfViewerUiLabels;

/** The English text of the headless components and hooks. */
export const defaultLabels: PdfViewerHeadlessLabels = {
  document: "Document",
  page: ({ pageNumber }) => `Page ${pageNumber}`,
  loading: "Loading document…",
  loadError: ({ error }) => `This document couldn’t be opened. ${error.message}`,
  unnamedLink: "Link",
  thumbnails: "Page thumbnails",
  thumbnail: ({ label, pageNumber }) =>
    label === String(pageNumber) ? `Page ${label}` : `Page ${label} (${pageNumber})`,
  searchCount: ({ current, total, isSearching }) => {
    if (total === 0) return isSearching ? "…" : "No results";
    return `${current ?? "–"} / ${total}${isSearching ? "+" : ""}`;
  },
  searchCountSpoken: ({ current, total, isSearching }) => {
    if (total === 0) return isSearching ? "Searching" : "No results";
    const count = current === null ? `${total} results` : `Result ${current} of ${total}`;
    return `${count}${isSearching ? ", still searching" : ""}`;
  },
  pageCount: ({ pageNumber, pageCount, hasLabels }) =>
    hasLabels ? `(${pageNumber} of ${pageCount})` : `of ${pageCount}`,
};
