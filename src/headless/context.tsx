"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";

import { PdfViewerStore } from "../core/store.ts";
import type {
  CursorMode,
  DocumentInitParameters,
  PdfSource,
  SidebarView,
  ViewerState,
  ZoomPreset,
} from "../core/types.ts";
import { defaultLabels, type PdfViewerHeadlessLabels, type PdfViewerLabels } from "./labels.ts";

const StoreContext = createContext<PdfViewerStore | null>(null);

/** An action the library starts from its own controls and hooks, which can fail. */
export type PdfViewerAction = "search" | "outline" | "print" | "download" | "fullscreen";

type ActionErrorReporter = (error: unknown, action: PdfViewerAction) => void;

/** Provider options that components read directly rather than through the store. */
interface ViewerConfig {
  labels: Partial<PdfViewerLabels>;
  reportActionError: ActionErrorReporter;
}

const ConfigContext = createContext<ViewerConfig | null>(null);
const NO_LABELS: Partial<PdfViewerLabels> = {};

export interface PdfViewerProviderProps {
  /** URL, `URL`, or raw bytes. Changing it (by identity) loads a new document. */
  src: PdfSource | null | undefined;
  children?: ReactNode | undefined;
  /**
   * URL of the pdf.js worker, e.g. with Vite:
   * `import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url"`.
   * Omit if you set `GlobalWorkerOptions.workerSrc` yourself.
   */
  workerSrc?: string | undefined;
  /** Extra `getDocument` options (cMapUrl, password, httpHeaders, …). Read on load only. */
  documentOptions?: Omit<DocumentInitParameters, "url" | "data"> | undefined;
  /** Default filename for downloads. Falls back to the URL's filename, then `document.pdf`. */
  filename?: string | undefined;
  /**
   * A scale (1 = 100%, 96/72 CSS px per PDF point, as pdf.js' `PDFViewer.currentScale`)
   * or a fit preset each document opens at. Read each time a document loads, so a new
   * value applies from the next `src`. Default `"page-fit"`.
   */
  initialScale?: number | ZoomPreset | undefined;
  /**
   * 1-based page each document opens at. Read each time a document loads, so a new value
   * applies from the next `src`. Default 1.
   */
  initialPage?: number | undefined;
  /**
   * Whether the thumbnail sidebar starts open. This, `initialSidebarView` and
   * `initialCursorMode` are the user's choices from then on, so they're read once, when
   * the provider mounts, and survive loading another document. Default `false`.
   */
  initialSidebarOpen?: boolean | undefined;
  /** What the sidebar shows first. Default `"thumbnails"`. */
  initialSidebarView?: SidebarView | undefined;
  /** Default `"text"`. */
  initialCursorMode?: CursorMode | undefined;
  /** Default 0.25. */
  minScale?: number | undefined;
  /** Default 5. */
  maxScale?: number | undefined;
  /**
   * Text the viewer sets (accessible names, status messages, counts), to translate it.
   * Merged over the English defaults (`defaultLabels`, `defaultUiLabels`), so pass only
   * what you change. Texts with values are functions, so you can order words and
   * pluralize. Pass a stable object (a module constant or `useMemo`): a new one
   * re-renders every component that reads it.
   */
  labels?: Partial<PdfViewerLabels> | undefined;
  onDocumentLoad?: ((document: PDFDocumentProxy) => void) | undefined;
  /** Called when a document fails to load. */
  onError?: ((error: Error) => void) | undefined;
  /**
   * Called when an action the library starts itself fails: a search from
   * `useSearchField`, an outline entry's `select()`, or the UI's print, download and full
   * screen controls. Without it, the error goes to the global `reportError`, like an
   * uncaught one. Document load failures go to `onError` instead.
   */
  onActionError?: ((error: Error, action: PdfViewerAction) => void) | undefined;
}

export function PdfViewerProvider(props: PdfViewerProviderProps): ReactNode {
  const { children, filename } = props;

  // Sidebar, cursor mode and min/max options are read once, when the store is created.
  // The initial scale and page are read again on every load, below.
  const [store] = useState(
    () =>
      new PdfViewerStore({
        initialScale: props.initialScale,
        initialPage: props.initialPage,
        initialSidebarOpen: props.initialSidebarOpen,
        initialSidebarView: props.initialSidebarView,
        initialCursorMode: props.initialCursorMode,
        minScale: props.minScale,
        maxScale: props.maxScale,
      }),
  );

  useDocumentLoading(store, props);

  useEffect(() => {
    store.setFilename(filename);
  }, [store, filename]);

  const onDocumentLoad = useLatest(props.onDocumentLoad);
  const onError = useLatest(props.onError);
  useEffect(() => {
    let previous = store.getState();
    return store.subscribe(() => {
      const last = previous;
      const next = store.getState();
      // First: a callback that throws, or that changes the state itself (going to a page,
      // say), must not be called again for the same document.
      previous = next;
      if (next.document && next.document !== last.document) {
        onDocumentLoad.current?.(next.document);
      }
      if (next.error && next.error !== last.error) {
        onError.current?.(next.error);
      }
    });
  }, [store, onDocumentLoad, onError]);

  const config = useViewerConfig(props.labels, props.onActionError);
  return (
    <StoreContext value={store}>
      <ConfigContext value={config}>{children}</ConfigContext>
    </StoreContext>
  );
}

/**
 * Loads `src`, again whenever it or the worker changes. `documentOptions`, `initialScale`
 * and `initialPage` are read when a load starts, so changing them alone doesn't reload.
 */
function useDocumentLoading(store: PdfViewerStore, props: PdfViewerProviderProps): void {
  const { src, workerSrc } = props;
  const documentOptions = useLatest(props.documentOptions);
  const initialView = useLatest({
    initialScale: props.initialScale,
    initialPage: props.initialPage,
  });
  useEffect(() => {
    if (!src) return;
    return store.load(src, documentOptions.current ?? {}, workerSrc, initialView.current);
  }, [store, src, workerSrc, documentOptions, initialView]);
}

/** What the provider shares besides the store. Changes only when `labels` does. */
function useViewerConfig(
  labels: Partial<PdfViewerLabels> = NO_LABELS,
  onActionError: PdfViewerProviderProps["onActionError"],
): ViewerConfig {
  const latestOnActionError = useLatest(onActionError);
  const reportActionError = useCallback<ActionErrorReporter>(
    (error, action) => {
      const handler = latestOnActionError.current;
      if (handler) handler(error instanceof Error ? error : new Error(String(error)), action);
      else reportError(error);
    },
    [latestOnActionError],
  );
  return useMemo(() => ({ labels, reportActionError }), [labels, reportActionError]);
}

/** A ref that always holds the latest `value`, for reading inside effects without re-running them. */
function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

/** The viewer's store, for imperative access. Must be used inside `<PdfViewerProvider>`. */
export function usePdfViewerStore(): PdfViewerStore {
  const store = use(StoreContext);
  if (!store) {
    throw new Error("react-pdfjs-viewer: hooks must be used inside <PdfViewerProvider>");
  }
  return store;
}

/**
 * Reports a failed action to the provider's `onActionError`, or else `reportError`.
 * Stable across renders.
 */
export function useActionErrorReporter(): ActionErrorReporter {
  return use(ConfigContext)?.reportActionError ?? reportError;
}

/** The labels passed to the provider, without defaults. The UI merges in its own. */
export function useLabelOverrides(): Partial<PdfViewerLabels> {
  return use(ConfigContext)?.labels ?? NO_LABELS;
}

/** The headless components' text: the provider's `labels` over the English defaults. */
export function useLabels(): PdfViewerHeadlessLabels {
  const overrides = useLabelOverrides();
  return useMemo(() => ({ ...defaultLabels, ...overrides }), [overrides]);
}

/**
 * Subscribes to one slice of viewer state; the component re-renders only when that
 * slice changes. The selector must return existing values, not build new objects.
 */
export function usePdfViewerState<T>(selector: (state: ViewerState) => T): T {
  const store = usePdfViewerStore();
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  const getSnapshot = (): T => selector(store.getState());
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
