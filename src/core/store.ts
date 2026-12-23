import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";

import { filenameFromSource, readPageGeometries, toInitSource } from "./document.ts";
import { saveAsFile } from "./download.ts";
import { loadOnce } from "./load-once.ts";
import {
  resolveDestination,
  type PagePosition,
  type PageTarget,
  type PdfDestination,
} from "./navigation.ts";
import {
  isSameGeometry,
  normalizeRotation,
  pageSizeOf,
  readPageGeometry,
  type PageGeometry,
} from "./page-geometry.ts";
import { loadPdfjs } from "./pdfjs.ts";
import { reportUncaught } from "./runtime.ts";
// Type-only, so it adds no static dependency: the module itself is imported on demand.
import type * as SearchModuleTypes from "./search.ts";
import { extractPageText, type PageText } from "./text.ts";
import { ThumbnailCache } from "./thumbnail-cache.ts";
import type {
  CursorMode,
  DocumentInitParameters,
  PageSize,
  PdfSource,
  Rotation,
  SearchMatch,
  SearchOptions,
  SearchState,
  SidebarView,
  ViewerState,
  ZoomMode,
  ZoomPreset,
} from "./types.ts";
import { clamp, fitScale, nextZoomStep, previousZoomStep } from "./zoom.ts";

export interface StoreOptions {
  /**
   * A scale (1 = 100%, 96/72 CSS px per PDF point, as pdf.js' `PDFViewer.currentScale`)
   * or a fit preset. Default `"page-fit"`.
   */
  initialScale?: number | ZoomPreset | undefined;
  /** 1-based page to open each document at. Default 1. */
  initialPage?: number | undefined;
  /** Default `false`. */
  initialSidebarOpen?: boolean | undefined;
  /** Default `"thumbnails"`. */
  initialSidebarView?: SidebarView | undefined;
  /** Default `"text"`. */
  initialCursorMode?: CursorMode | undefined;
  /** Default 0.25. */
  minScale?: number | undefined;
  /** Default 5. */
  maxScale?: number | undefined;
  /** How many rendered thumbnails to keep in memory. Default 200. */
  thumbnailCacheSize?: number | undefined;
}

/** Where a document opens: what `load()` can set for each document. */
export type InitialView = Pick<StoreOptions, "initialScale" | "initialPage">;

/** One call to `load()`: lets its cleanup cancel exactly that load. */
interface LoadAttempt {
  readonly controller: AbortController;
  loadingTask: PDFDocumentLoadingTask | null;
}

/**
 * The scroll container the store navigates. `<PdfPages>` implements it; a custom page
 * renderer can implement it too and attach it with `store.attachScroller()`.
 */
export interface PageScroller {
  /**
   * Scrolls a 0-based page into view: its top, or `position` on it. Called before the
   * page is laid out too (right after a document loads, for example): remember the
   * target and apply it once the layout includes that page.
   */
  scrollToPage(pageIndex: number, position?: PagePosition): void;
  /** Scrolls a rendered element or text range into view. */
  scrollToRect(target: { getBoundingClientRect(): DOMRect }): void;
  getViewportSize(): { width: number; height: number };
  /** Space around each page, in px. */
  getPagePadding(): number;
}

/** A highlighted element or text range. */
type HighlightTarget = Parameters<PageScroller["scrollToRect"]>[0];

/** Store methods used by the library's own components. Not exported from the package. */
export interface StoreInternals {
  /**
   * The active match is now highlighted at `target`: scrolls it into view if that's what
   * `setActiveMatch` is waiting for. Returns a function to call when the highlight goes.
   */
  activeMatchShown(match: SearchMatch, target: HighlightTarget): () => void;
}

const EMPTY_SEARCH: SearchState = {
  query: "",
  options: { caseSensitive: false, wholeWord: false, matchDiacritics: false },
  status: "idle",
  matches: [],
  activeIndex: -1,
  pagesSearched: 0,
};

// Assigned by the class's `static` block below. Declared first because that block runs
// while the class is being defined.
let getInternals: (store: PdfViewerStore) => StoreInternals;

/** The library's own components use this to reach the store's private methods. */
export function storeInternals(store: PdfViewerStore): StoreInternals {
  return getInternals(store);
}

/**
 * All viewer state and actions. Components read state through `useSyncExternalStore`
 * and call actions through the hooks in `hooks.ts`.
 */
export class PdfViewerStore {
  readonly minScale: number;
  readonly maxScale: number;
  /** Rendered thumbnails, shared by every `<PdfThumbnails>` of this viewer. */
  readonly thumbnails: ThumbnailCache;

  #state: ViewerState;
  readonly #listeners = new Set<() => void>();
  #initialZoom: { scale: number; zoomMode: ZoomMode };

  #scroller: PageScroller | null = null;
  /** Where to scroll once a scroller attaches (navigation before `<PdfPages>` mounted). */
  #pendingTarget: PageTarget | null = null;
  #initialPage: number;
  #pageTextCache = new Map<number, Promise<PageText>>();
  #currentLoad: LoadAttempt | null = null;
  #searchController: AbortController | null = null;
  /** The match the next rendered highlight should scroll into view. */
  #matchToReveal: SearchMatch | null = null;
  /** The active match's highlight, while its page is rendered. */
  #shownMatch: { match: SearchMatch; target: HighlightTarget } | null = null;
  #filename: string | undefined;
  #sourceFilename: string | undefined;

  constructor(options: StoreOptions = {}) {
    this.minScale = options.minScale ?? 0.25;
    this.maxScale = options.maxScale ?? 5;
    this.thumbnails = new ThumbnailCache(options.thumbnailCacheSize ?? 200);
    this.#initialPage = options.initialPage ?? 1;
    this.#initialZoom = this.#openingZoom(options.initialScale);

    this.#state = {
      status: "idle",
      error: null,
      document: null,
      numPages: 0,
      pageSizes: [],
      pageGeometries: [],
      currentPage: 1,
      ...this.#initialZoom,
      rotation: 0,
      cursorMode: options.initialCursorMode ?? "text",
      isSidebarOpen: options.initialSidebarOpen ?? false,
      sidebarView: options.initialSidebarView ?? "thumbnails",
      isSearchOpen: false,
      isDownloading: false,
      search: EMPTY_SEARCH,
    };
  }

  // ---------------------------------------------------------------------------
  // State subscription (for useSyncExternalStore)
  // ---------------------------------------------------------------------------

  getState(): ViewerState {
    return this.#state;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #update(changes: Partial<ViewerState>): void {
    this.#state = { ...this.#state, ...changes };
    for (const listener of this.#listeners) {
      // An app's failing callback must not stop the other listeners, or the action that
      // made the change (a document that has just loaded, say).
      try {
        listener();
      } catch (error) {
        reportUncaught(error);
      }
    }
  }

  #updateSearch(changes: Partial<SearchState>): void {
    this.#update({ search: { ...this.#state.search, ...changes } });
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  /**
   * Loads a document. Returns a function that cancels the load / closes the document.
   *
   * `view` sets where this and later documents open, replacing the constructor's
   * `initialScale` and `initialPage` (an omitted one goes back to its default). Without
   * it, they open as the previous one did.
   */
  load(
    source: PdfSource,
    options: Omit<DocumentInitParameters, "url" | "data"> = {},
    workerSrc?: string,
    view?: InitialView,
  ): () => void {
    if (view) {
      this.#initialPage = view.initialPage ?? 1;
      this.#initialZoom = this.#openingZoom(view.initialScale);
    }
    this.#reset();
    this.#sourceFilename = filenameFromSource(source);

    const attempt: LoadAttempt = { controller: new AbortController(), loadingTask: null };
    this.#currentLoad = attempt;
    this.#update({ status: "loading" });

    this.#open(source, options, workerSrc, attempt).catch((error: unknown) => {
      if (attempt.controller.signal.aborted) return;
      this.#update({ status: "error", error: toError(error) });
    });

    return () => {
      // Otherwise a later load() has already closed it.
      if (this.#currentLoad === attempt) this.#reset();
    };
  }

  async #open(
    source: PdfSource,
    options: Omit<DocumentInitParameters, "url" | "data">,
    workerSrc: string | undefined,
    attempt: LoadAttempt,
  ): Promise<void> {
    const { signal } = attempt.controller;
    const pdfjs = await loadPdfjs();
    signal.throwIfAborted();

    if (workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
    attempt.loadingTask = pdfjs.getDocument({ ...options, ...toInitSource(source) });
    const doc = await attempt.loadingTask.promise;
    signal.throwIfAborted();

    await this.#showDocument(doc, signal);
  }

  async #showDocument(doc: PDFDocumentProxy, signal: AbortSignal): Promise<void> {
    // Show the document right away, assuming every page is the size of the one it opens
    // at, which a fit zoom fits. The real sizes are filled in below without blocking.
    const initialPage = clamp(Math.round(this.#initialPage) || 1, 1, doc.numPages);
    const openingPage = readPageGeometry(
      await doc.getPage(initialPage).catch(() => doc.getPage(1)), // a damaged page
    );
    signal.throwIfAborted();

    const pageGeometries = Array.from({ length: doc.numPages }, () => openingPage);
    this.#update({
      status: "ready",
      document: doc,
      numPages: doc.numPages,
      pageGeometries,
      pageSizes: sizesOf(pageGeometries, this.#state.rotation),
      currentPage: initialPage,
    });
    this.#applyZoomPreset();
    if (initialPage > 1) this.#scrollTo({ pageIndex: initialPage - 1 });

    for await (const batch of readPageGeometries(doc, () => this.#state.currentPage)) {
      if (signal.aborted) return;
      this.#updatePageGeometries(batch);
    }
  }

  #updatePageGeometries(batch: [pageIndex: number, geometry: PageGeometry][]): void {
    const current = this.#state.pageGeometries;
    let next: PageGeometry[] | null = null;
    for (const [pageIndex, geometry] of batch) {
      if (isSameGeometry(current[pageIndex], geometry)) continue;

      next ??= [...current]; // copy only if something changed
      next[pageIndex] = geometry;
    }
    if (!next) return;
    this.#update({ pageGeometries: next, pageSizes: sizesOf(next, this.#state.rotation) });
  }

  /** Back to "no document". Cursor mode and the sidebar are user preferences, so they stay. */
  #reset(): void {
    const closing = this.#currentLoad;
    closing?.controller.abort();
    this.#currentLoad = null;
    this.#searchController?.abort();
    this.#searchController = null;
    this.#pageTextCache = new Map();
    this.#matchToReveal = null;
    this.#shownMatch = null;
    this.#pendingTarget = null;
    this.thumbnails.clear();

    this.#update({
      status: "idle",
      error: null,
      document: null,
      numPages: 0,
      pageSizes: [],
      pageGeometries: [],
      currentPage: 1,
      ...this.#initialZoom,
      rotation: 0,
      search: EMPTY_SEARCH,
    });
    void closing?.loadingTask?.destroy();
  }

  // ---------------------------------------------------------------------------
  // Page navigation
  // ---------------------------------------------------------------------------

  /** Scrolls to a 1-based page number (clamped to the document). */
  goToPage(pageNumber: number): void {
    const { numPages } = this.#state;
    if (numPages === 0 || Number.isNaN(pageNumber)) return;

    const page = clamp(Math.round(pageNumber), 1, numPages);
    this.#scrollTo({ pageIndex: page - 1 });
  }

  /**
   * Scrolls to where a link, outline entry or named destination points. Resolves to
   * `false` if the destination isn't in this document.
   */
  async goToDestination(destination: PdfDestination): Promise<boolean> {
    const doc = this.#state.document;
    if (!doc) return false;

    const target = await resolveDestination(doc, destination, this.#state.rotation).catch(
      () => null,
    );
    if (!target || doc !== this.#state.document) return false;
    this.#scrollTo(target);
    return true;
  }

  /** Scrolls now if a scroller is attached, otherwise as soon as one is. */
  #scrollTo(target: PageTarget): void {
    if (this.#scroller) {
      const { pageIndex, ...position } = target;
      this.#scroller.scrollToPage(pageIndex, position);
    } else {
      this.#pendingTarget = target;
    }
    this.#setCurrentPage(target.pageIndex + 1);
  }

  nextPage(): void {
    this.goToPage(this.#state.currentPage + 1);
  }

  previousPage(): void {
    this.goToPage(this.#state.currentPage - 1);
  }

  firstPage(): void {
    this.goToPage(1);
  }

  lastPage(): void {
    this.goToPage(this.#state.numPages);
  }

  #setCurrentPage(pageNumber: number): void {
    if (pageNumber !== this.#state.currentPage) this.#update({ currentPage: pageNumber });
  }

  // ---------------------------------------------------------------------------
  // Zoom
  // ---------------------------------------------------------------------------

  /**
   * Sets a fixed scale. 1 = 100%, the page's real size: 96/72 CSS px per PDF point, the
   * same as pdf.js' `PDFViewer.currentScale`.
   */
  setScale(scale: number): void {
    this.#setScale(scale, "custom");
  }

  zoomIn(): void {
    this.setScale(nextZoomStep(this.#state.scale) ?? this.maxScale);
  }

  zoomOut(): void {
    this.setScale(previousZoomStep(this.#state.scale) ?? this.minScale);
  }

  /** Fits the current page to the viewport, and keeps it fitted as the viewport resizes. */
  zoomTo(preset: ZoomPreset): void {
    this.#update({ zoomMode: preset });
    this.#applyZoomPreset();
  }

  /** The zoom a document opens at. A fit preset is applied once the page can be measured. */
  #openingZoom(initialScale: number | ZoomPreset = "page-fit"): {
    scale: number;
    zoomMode: ZoomMode;
  } {
    if (typeof initialScale !== "number") return { scale: 1, zoomMode: initialScale };
    if (Number.isNaN(initialScale)) return this.#openingZoom();
    return { scale: clamp(initialScale, this.minScale, this.maxScale), zoomMode: "custom" };
  }

  #setScale(scale: number, zoomMode: ZoomMode): void {
    if (Number.isNaN(scale)) return;
    const clamped = clamp(scale, this.minScale, this.maxScale);
    if (clamped !== this.#state.scale || zoomMode !== this.#state.zoomMode) {
      this.#update({ scale: clamped, zoomMode });
    }
  }

  /** Recomputes the scale for a fit preset. Runs on load, on resize and when a preset is picked. */
  #applyZoomPreset(): void {
    const { zoomMode, pageSizes, currentPage } = this.#state;
    const page = pageSizes[currentPage - 1];
    if (zoomMode === "custom" || !page) return;
    const viewport = this.#scroller?.getViewportSize();
    if (!viewport) return;
    if (viewport.width <= 0 || viewport.height <= 0) return; // not laid out yet

    const padding = this.#scroller?.getPagePadding() ?? 0;
    this.#setScale(fitScale(zoomMode, page, viewport, padding), zoomMode);
  }

  // ---------------------------------------------------------------------------
  // Rotation
  // ---------------------------------------------------------------------------

  /** Rotates every page to `degrees` clockwise (a multiple of 90; others are rounded). */
  setRotation(degrees: number): void {
    if (!Number.isFinite(degrees)) return;
    const rotation = normalizeRotation(degrees);
    if (rotation === this.#state.rotation) return;

    // Rendered thumbnails show the old orientation.
    this.thumbnails.clear();
    this.#update({ rotation, pageSizes: sizesOf(this.#state.pageGeometries, rotation) });
    this.#applyZoomPreset();
  }

  rotateClockwise(): void {
    this.setRotation(this.#state.rotation + 90);
  }

  rotateCounterClockwise(): void {
    this.setRotation(this.#state.rotation - 90);
  }

  // ---------------------------------------------------------------------------
  // Cursor mode, sidebar, download
  // ---------------------------------------------------------------------------

  setCursorMode(mode: CursorMode): void {
    if (mode !== this.#state.cursorMode) this.#update({ cursorMode: mode });
  }

  /** Switches between "text" and "hand". From any other mode (your own), goes to "text". */
  toggleCursorMode(): void {
    this.setCursorMode(this.#state.cursorMode === "text" ? "hand" : "text");
  }

  setSidebarOpen(isOpen: boolean): void {
    if (isOpen !== this.#state.isSidebarOpen) this.#update({ isSidebarOpen: isOpen });
  }

  toggleSidebar(): void {
    this.setSidebarOpen(!this.#state.isSidebarOpen);
  }

  setSidebarView(view: SidebarView): void {
    if (view !== this.#state.sidebarView) this.#update({ sidebarView: view });
  }

  /** Shows or hides the search bar. Hiding it also clears the search. */
  setSearchOpen(isOpen: boolean): void {
    if (isOpen !== this.#state.isSearchOpen) this.#update({ isSearchOpen: isOpen });
    if (!isOpen) this.clearSearch();
  }

  toggleSearchOpen(): void {
    this.setSearchOpen(!this.#state.isSearchOpen);
  }

  /** Default `download()` filename. When unset, the URL's filename is used if it has one. */
  setFilename(filename: string | undefined): void {
    this.#filename = filename;
  }

  /** Saves the original PDF bytes. */
  async download(filename?: string): Promise<void> {
    const doc = this.#state.document;
    if (!doc || this.#state.isDownloading) return;

    this.#update({ isDownloading: true });
    try {
      const bytes = await doc.getData();
      saveAsFile(bytes, filename ?? this.#filename ?? this.#sourceFilename ?? "document.pdf");
    } finally {
      this.#update({ isDownloading: false });
    }
  }

  // ---------------------------------------------------------------------------
  // Search
  // ---------------------------------------------------------------------------

  /** Starts (or restarts) a search. Results stream into `search.matches` as pages are scanned. */
  async search(query: string, options: SearchOptions = {}): Promise<void> {
    this.#searchController?.abort();
    const controller = new AbortController();
    this.#searchController = controller;
    this.#matchToReveal = null;

    const resolvedOptions = {
      caseSensitive: options.caseSensitive ?? false,
      wholeWord: options.wholeWord ?? false,
      matchDiacritics: options.matchDiacritics ?? false,
    };
    // Before anything async, so a search field that appears meanwhile shows this query
    // instead of searching for its own empty one.
    const canSearch = this.#state.document !== null && query.trim() !== "";
    this.#update({
      search: {
        ...EMPTY_SEARCH,
        query,
        options: resolvedOptions,
        status: canSearch ? "searching" : "idle",
      },
    });

    const { buildSearchRegExp, pickFirstActiveMatch, scanPages } = await loadSearch().catch(
      (error: unknown) => {
        if (!controller.signal.aborted) this.#updateSearch({ status: "idle" });
        throw error;
      },
    );
    if (controller.signal.aborted) return; // a newer search, or a cleared one, took over

    const regex = buildSearchRegExp(query, resolvedOptions);
    const doc = this.#state.document;
    if (!regex || !doc) {
      this.#update({ search: { ...EMPTY_SEARCH, query, options: resolvedOptions } });
      return;
    }

    this.#update({
      search: { ...EMPTY_SEARCH, query, options: resolvedOptions, status: "searching" },
    });

    const currentPageIndex = this.#state.currentPage - 1;
    const getPageText = (pageIndex: number): Promise<PageText> => this.getPageText(pageIndex);
    for await (const progress of scanPages(
      doc.numPages,
      getPageText,
      regex,
      resolvedOptions,
      controller.signal,
    )) {
      const matches = [...this.#state.search.matches, ...progress.newMatches];
      const hasActiveMatch = this.#state.search.activeIndex !== -1;

      this.#updateSearch({
        matches,
        pagesSearched: progress.pagesSearched,
        status: progress.isComplete ? "done" : "searching",
      });

      if (!hasActiveMatch) {
        const first = pickFirstActiveMatch(matches, currentPageIndex, progress.isComplete);
        if (first !== -1) this.setActiveMatch(first);
      }
    }
  }

  clearSearch(): void {
    this.#searchController?.abort();
    this.#matchToReveal = null;
    if (this.#state.search !== EMPTY_SEARCH) this.#update({ search: EMPTY_SEARCH });
  }

  nextMatch(): void {
    this.#stepActiveMatch(1);
  }

  previousMatch(): void {
    this.#stepActiveMatch(-1);
  }

  /** Makes a match active and scrolls it into view. */
  setActiveMatch(index: number): void {
    const match = this.#state.search.matches[index];
    if (!match) return;

    this.#updateSearch({ activeIndex: index });
    // Already highlighted (the only result, say): no new highlight will come to scroll to.
    if (this.#shownMatch?.match === match) {
      this.#scroller?.scrollToRect(this.#shownMatch.target);
      return;
    }
    this.#matchToReveal = match;
    this.goToPage(match.pageIndex + 1);
  }

  #stepActiveMatch(direction: 1 | -1): void {
    const { matches, activeIndex } = this.#state.search;
    if (matches.length === 0) return;

    // With nothing active yet, "next" starts at the first match and "previous" at the last.
    const from = activeIndex === -1 ? (direction === 1 ? -1 : 0) : activeIndex;
    const to = (from + direction + matches.length) % matches.length;
    this.setActiveMatch(to);
  }

  /** The searchable text of a page (0-based), extracted once and cached. */
  getPageText(pageIndex: number): Promise<PageText> {
    const doc = this.#state.document;
    if (!doc) return Promise.reject(new Error("No document loaded"));

    let pageText = this.#pageTextCache.get(pageIndex);
    if (!pageText) {
      pageText = doc.getPage(pageIndex + 1).then(extractPageText);
      pageText.catch(() => this.#pageTextCache.delete(pageIndex)); // allow a retry
      this.#pageTextCache.set(pageIndex, pageText);
    }
    return pageText;
  }

  // ---------------------------------------------------------------------------
  // Scroll container integration (implemented by <PdfPages>, or your own renderer)
  // ---------------------------------------------------------------------------

  /**
   * Connects the scroll container that navigation, search and fit-to-page zoom act on.
   * Only one is active at a time. Returns a function that detaches it.
   */
  attachScroller(scroller: PageScroller): () => void {
    this.#scroller = scroller;
    this.#applyZoomPreset();

    const pending = this.#pendingTarget;
    this.#pendingTarget = null;
    if (pending) this.#scrollTo(pending);

    return () => {
      if (this.#scroller === scroller) this.#scroller = null;
    };
  }

  /** Reports the 1-based page the user is reading, as the scroll container scrolls. */
  reportCurrentPage(pageNumber: number): void {
    this.#setCurrentPage(pageNumber);
  }

  /** Reports that the scroll container resized, so an active fit-to-page zoom re-fits. */
  reportViewportResize(): void {
    this.#applyZoomPreset();
  }

  // ---------------------------------------------------------------------------
  // Internals used by the library's own components (see `storeInternals`)
  // ---------------------------------------------------------------------------

  #activeMatchShown(match: SearchMatch, target: HighlightTarget): () => void {
    const shown = { match, target };
    this.#shownMatch = shown;
    if (this.#matchToReveal === match) {
      this.#matchToReveal = null;
      this.#scroller?.scrollToRect(target);
    }
    return () => {
      if (this.#shownMatch === shown) this.#shownMatch = null;
    };
  }

  static {
    // A static block can reach `#private` members. This gives the library's components
    // access to them without making them part of the public class.
    getInternals = (store) => ({
      activeMatchShown: (match, target) => store.#activeMatchShown(match, target),
    });
  }
}

/**
 * The search code (matching, text normalization) is loaded on the first search, so
 * viewers that never search don't download it. Like pdf.js, it's a separate chunk.
 */
const loadSearch: () => Promise<typeof SearchModuleTypes> = loadOnce(() => import("./search.ts"));

/** Page sizes at scale 1, with each page's own rotation and the viewer's applied. */
function sizesOf(geometries: readonly PageGeometry[], rotation: Rotation): readonly PageSize[] {
  return geometries.map((geometry) => {
    const { width, height } = pageSizeOf(geometry);
    return rotation % 180 === 0 ? { width, height } : { width: height, height: width };
  });
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
