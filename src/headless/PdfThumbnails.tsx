"use client";

import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";

import { computeListLayout, indexesIn, itemIndexAt, type ListLayout } from "../core/layout.ts";
import type { PdfViewerStore } from "../core/store.ts";
import type { Rotation } from "../core/types.ts";
import { releaseCanvas } from "./canvas.ts";
import { useLabels, usePdfViewerState, usePdfViewerStore } from "./context.tsx";
import { useContentWidth } from "./use-content-width.ts";
import { usePageLabels } from "./use-page-labels.ts";
import { usePixelRatio } from "./use-pixel-ratio.ts";
import { useVirtualList } from "./use-virtual-list.ts";

/** What `thumbnailClassName` and `thumbnailStyle` functions get for each thumbnail. */
export interface ThumbnailState {
  /** Whether it's the page being read. */
  isCurrent: boolean;
  /** 1-based. */
  pageNumber: number;
}

export interface PdfThumbnailsProps {
  /** Added to the list's own class. */
  className?: string | undefined;
  /** Inline styles for the list. */
  style?: CSSProperties | undefined;
  /**
   * Added to each thumbnail button (`.rpv-thumbnail`), alongside ours. Pass a function to
   * style by state, such as the current page, with class-based styling (StyleX, Tailwind).
   */
  thumbnailClassName?: string | ((state: ThumbnailState) => string | undefined) | undefined;
  /** Inline styles for each thumbnail button. Pass a function to style by state. */
  thumbnailStyle?:
    | CSSProperties
    | ((state: ThumbnailState) => CSSProperties | undefined)
    | undefined;
  /**
   * Thumbnail image width, in px, or `"auto"` to fill the list's width inside its
   * padding, following it as it resizes. With `"auto"`, give the list some padding so the
   * current-page outline and focus ring aren't cut off. Default 120.
   */
  width?: number | "auto" | undefined;
  /** Space between thumbnails, in px. Default 16. */
  gap?: number | undefined;
  /** How far beyond the viewport to render thumbnails, as a fraction of its height. Default 1. */
  overscan?: number | undefined;
  /** How long a thumbnail must stay in view before it renders, in ms. Default 120. */
  renderDelay?: number | undefined;
}

/** Height of the page-number label under each thumbnail, in px. */
const LABEL_HEIGHT = 20;

/** Scrollable list of page thumbnails. Click one to go to that page; follows the current page. */
export function PdfThumbnails(props: PdfThumbnailsProps): ReactNode {
  const { className, style, gap = 16, overscan = 1, renderDelay = 120 } = props;
  const { thumbnailClassName, thumbnailStyle } = props;
  const store = usePdfViewerStore();
  const doc = usePdfViewerState((state) => state.document);
  const pageSizes = usePdfViewerState((state) => state.pageSizes);
  const currentPage = usePdfViewerState((state) => state.currentPage);
  const rotation = usePdfViewerState((state) => state.rotation);
  const pixelRatio = usePixelRatio();
  const { labelOf } = usePageLabels();
  const labels = useLabels();
  const containerRef = useRef<HTMLElement>(null);
  const isAutoWidth = props.width === "auto";
  const measuredWidth = useContentWidth(containerRef, isAutoWidth);
  const width = props.width === "auto" ? measuredWidth : (props.width ?? 120);

  const layout = useMemo(() => {
    function thumbnailHeight(index: number): number {
      const page = pageSizes[index]!;
      return Math.round((width * page.height) / page.width) + LABEL_HEIGHT;
    }
    // Nothing to lay out until an "auto" width has been measured.
    return computeListLayout(width > 0 ? pageSizes.length : 0, thumbnailHeight, gap);
  }, [pageSizes, width, gap]);

  const visibleThumbnails = useVirtualList(containerRef, layout, {
    overscan,
    onLayoutChange(previous, next, container) {
      if (previous?.count === next.count) keepPlace(container, previous, next, currentPage - 1);
    },
  });
  useKeepInView(containerRef, layout, currentPage - 1);

  return (
    <nav
      ref={containerRef}
      className={className ? `rpv-thumbnails ${className}` : "rpv-thumbnails"}
      // A scrollbar appearing would narrow an "auto" width, which shortens the list, which
      // can remove the scrollbar again. Reserving its space keeps the width steady.
      style={isAutoWidth ? { scrollbarGutter: "stable", ...style } : style}
      aria-label={labels.thumbnails}
    >
      {/* A list with each item's position, like the pages (see PdfPages). */}
      <ol
        // Explicit role: Safari drops list semantics from lists with `list-style: none`.
        // oxlint-disable-next-line jsx-a11y/no-redundant-roles
        role="list"
        className="rpv-thumbnails-inner"
        style={{ height: layout.totalHeight }}
      >
        {doc &&
          indexesIn(visibleThumbnails).map((pageIndex) => {
            const label = labelOf(pageIndex + 1);
            const state = { isCurrent: pageIndex === currentPage - 1, pageNumber: pageIndex + 1 };
            return (
              <Thumbnail
                key={pageIndex}
                store={store}
                document={doc}
                pageIndex={pageIndex}
                pageCount={pageSizes.length}
                rotation={rotation}
                label={label}
                accessibleName={labels.thumbnail({ label, pageNumber: pageIndex + 1 })}
                top={layout.tops[pageIndex]!}
                width={width}
                imageHeight={layout.heights[pageIndex]! - LABEL_HEIGHT}
                isCurrent={state.isCurrent}
                className={
                  typeof thumbnailClassName === "function"
                    ? thumbnailClassName(state)
                    : thumbnailClassName
                }
                style={
                  typeof thumbnailStyle === "function" ? thumbnailStyle(state) : thumbnailStyle
                }
                pixelRatio={pixelRatio}
                renderDelay={renderDelay}
              />
            );
          })}
      </ol>
    </nav>
  );
}

/**
 * Keeps the same thumbnails in view when their sizes change (page sizes loading, a wider
 * list): the current page's if it's in view, otherwise wherever the user scrolled to.
 */
function keepPlace(
  container: HTMLElement,
  previous: ListLayout,
  next: ListLayout,
  currentIndex: number,
): void {
  if (next.count === 0) return;
  const { scrollTop } = container;
  const anchor = isInView(container, previous, currentIndex)
    ? currentIndex
    : itemIndexAt(previous, scrollTop);
  container.scrollTop = next.tops[anchor]! + scrollTop - previous.tops[anchor]!;
}

/** Whether the item is entirely in view. */
function isInView(container: HTMLElement, layout: ListLayout, index: number): boolean {
  const { scrollTop, clientHeight } = container;
  const top = layout.tops[index]!;
  return top >= scrollTop && top + layout.heights[index]! <= scrollTop + clientHeight;
}

/**
 * Scrolls the list to the given item when that changes, centering it if it was
 * off-screen. Not when only the layout does: the user may have scrolled elsewhere.
 */
function useKeepInView(
  containerRef: RefObject<HTMLElement | null>,
  layout: ListLayout,
  index: number,
): void {
  const layoutRef = useRef(layout);
  useLayoutEffect(() => {
    layoutRef.current = layout;
  });

  const isLaidOut = index < layout.count;
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !isLaidOut) return;

    const current = layoutRef.current;
    if (!isInView(container, current, index)) {
      container.scrollTop =
        current.tops[index]! - (container.clientHeight - current.heights[index]!) / 2;
    }
  }, [containerRef, isLaidOut, index]);
}

interface ThumbnailProps {
  store: PdfViewerStore;
  document: PDFDocumentProxy;
  pageIndex: number;
  pageCount: number;
  rotation: Rotation;
  /** The page's label, or its number. */
  label: string;
  accessibleName: string;
  top: number;
  width: number;
  imageHeight: number;
  isCurrent: boolean;
  /** The app's class and inline styles for the button. */
  className: string | undefined;
  style: CSSProperties | undefined;
  /** The screen's device pixel ratio. */
  pixelRatio: number;
  renderDelay: number;
}

const Thumbnail = memo(function Thumbnail(props: ThumbnailProps) {
  const { store, pageIndex, pageCount, label, accessibleName, top, width, imageHeight } = props;
  const { isCurrent, className, style } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useThumbnailImage(props, canvasRef);

  return (
    <li
      className="rpv-thumbnail-item"
      style={{ top, width }}
      aria-posinset={pageIndex + 1}
      aria-setsize={pageCount}
    >
      <button
        type="button"
        className={className ? `rpv-thumbnail ${className}` : "rpv-thumbnail"}
        style={style}
        aria-label={accessibleName}
        aria-current={isCurrent ? "page" : undefined}
        data-current={isCurrent ? "" : undefined}
        onClick={() => store.goToPage(pageIndex + 1)}
      >
        <canvas
          ref={canvasRef}
          className="rpv-thumbnail-image"
          style={{ width, height: imageHeight }}
        />
        <span className="rpv-thumbnail-label" aria-hidden="true">
          {label}
        </span>
      </button>
    </li>
  );
});

/**
 * Draws the page into the thumbnail canvas: from the store's cache when it has been
 * rendered before, otherwise by rendering it (after `renderDelay`) and caching the result.
 * When only the size changes, the old image stays, stretched, until the new one is ready.
 */
function useThumbnailImage(
  props: ThumbnailProps,
  canvasRef: RefObject<HTMLCanvasElement | null>,
): void {
  const { store, document: doc, pageIndex, rotation, width, pixelRatio, renderDelay } = props;
  const pixelWidth = Math.round(width * pixelRatio);

  // An image of another document, page or orientation is wrong, not just the wrong size.
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (canvas) releaseCanvas(canvas);
    };
    // Not read here: they're what makes the image wrong.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [canvasRef, doc, pageIndex, rotation]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const cached = store.thumbnails.get(pageIndex, pixelWidth);
    if (cached) {
      drawBitmap(canvas, cached);
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    let renderTask: RenderTask | undefined;
    const target = document.createElement("canvas");

    async function renderThumbnail(visible: HTMLCanvasElement): Promise<void> {
      const page = await doc.getPage(pageIndex + 1);
      signal.throwIfAborted();

      const pageRotation = page.rotate + rotation;
      const pageWidth = page.getViewport({ scale: 1, rotation: pageRotation }).width;
      const viewport = page.getViewport({
        scale: pixelWidth / pageWidth,
        rotation: pageRotation,
      });
      target.width = Math.max(1, Math.floor(viewport.width));
      target.height = Math.max(1, Math.floor(viewport.height));

      renderTask = page.render({ canvas: target, viewport });
      await renderTask.promise;
      signal.throwIfAborted();

      const bitmap = await createImageBitmap(target);
      // Rotating or switching documents meanwhile cleared the cache; this is stale.
      if (signal.aborted) {
        bitmap.close();
        return;
      }
      store.thumbnails.set(pageIndex, pixelWidth, bitmap);
      drawBitmap(visible, bitmap);
      releaseCanvas(target);
    }

    const timer = setTimeout(() => {
      // A cancelled or failed render just leaves what's there: an older size, or blank.
      renderThumbnail(canvas).catch(() => {});
    }, renderDelay);

    return () => {
      controller.abort();
      clearTimeout(timer);
      renderTask?.cancel();
      releaseCanvas(target);
    };
  }, [store, doc, pageIndex, rotation, pixelWidth, renderDelay, canvasRef]);
}

function drawBitmap(canvas: HTMLCanvasElement, bitmap: ImageBitmap): void {
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
}
