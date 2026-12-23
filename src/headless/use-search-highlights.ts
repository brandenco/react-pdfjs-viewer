"use client";

import type { TextLayer } from "pdfjs-dist";
import { useEffect, useMemo, useState } from "react";

import { applyHighlights } from "../core/highlights.ts";
import { storeInternals } from "../core/store.ts";
import { splitIntoItemSegments, type PageText, type TextRange } from "../core/text.ts";
import type { SearchMatch } from "../core/types.ts";
import { usePdfViewerState, usePdfViewerStore } from "./context.tsx";

/**
 * Highlights this page's search matches on its text layer, and scrolls the active
 * match into view when the store asked for it (after "next match", for example).
 */
export function useSearchHighlights(pageIndex: number, textLayer: TextLayer | null): void {
  const store = usePdfViewerStore();
  const { ranges, activeMatch } = usePageMatches(pageIndex);

  useEffect(() => {
    if (!textLayer || ranges.length === 0) return;
    const layer = textLayer;

    let isCurrent = true;
    let removeHighlights: (() => void) | undefined;
    let forgetActive: (() => void) | undefined;

    function highlight(pageText: PageText): void {
      if (!isCurrent) return;

      const highlights = applyHighlights(
        layer.textDivs,
        layer.textContentItemsStr,
        splitIntoItemSegments(pageText, ranges),
      );
      removeHighlights = highlights.remove;

      if (highlights.active && activeMatch) {
        forgetActive = storeInternals(store).activeMatchShown(activeMatch, highlights.active);
      }
    }

    // Reading the text fails only if the document was closed meanwhile; nothing to show then.
    store.getPageText(pageIndex).then(highlight, () => {});

    return () => {
      isCurrent = false;
      forgetActive?.();
      removeHighlights?.();
    };
  }, [store, pageIndex, textLayer, ranges, activeMatch]);
}

interface PageMatches {
  ranges: readonly TextRange[];
  activeMatch: SearchMatch | null;
}

const NO_MATCHES: PageMatches = { ranges: [], activeMatch: null };

/**
 * This page's slice of the search results. Each search progress report creates a new
 * `matches` array, but a page's matches all arrive in one report: the previous result
 * is kept while it's the same, so pages whose matches didn't change keep their
 * highlights instead of redoing them several times a second.
 */
function usePageMatches(pageIndex: number): PageMatches {
  const matches = usePdfViewerState((state) => state.search.matches);
  const activeIndex = usePdfViewerState((state) => state.search.activeIndex);
  const latest = useMemo(
    () => pageMatches(matches, activeIndex, pageIndex),
    [matches, activeIndex, pageIndex],
  );

  // React's "adjust state while rendering" pattern: keep the earlier object until the
  // slice actually changes.
  const [stable, setStable] = useState(latest);
  if (stable !== latest && !isSamePageMatches(stable, latest)) {
    setStable(latest);
    return latest;
  }
  return stable;
}

function pageMatches(
  matches: readonly SearchMatch[],
  activeIndex: number,
  pageIndex: number,
): PageMatches {
  const first = firstMatchOnOrAfter(matches, pageIndex);
  if (matches[first]?.pageIndex !== pageIndex) return NO_MATCHES;

  const ranges: TextRange[] = [];
  let activeMatch: SearchMatch | null = null;
  for (let index = first; matches[index]?.pageIndex === pageIndex; index++) {
    const match = matches[index]!;
    const isActive = index === activeIndex;
    if (isActive) activeMatch = match;
    ranges.push({ start: match.start, end: match.end, isActive });
  }
  return { ranges, activeMatch };
}

function isSamePageMatches(a: PageMatches, b: PageMatches): boolean {
  if (a.activeMatch !== b.activeMatch || a.ranges.length !== b.ranges.length) return false;
  return a.ranges.every((range, index) => {
    const other = b.ranges[index]!;
    return (
      range.start === other.start && range.end === other.end && range.isActive === other.isActive
    );
  });
}

/** Binary search: matches are sorted by page. */
function firstMatchOnOrAfter(matches: readonly SearchMatch[], pageIndex: number): number {
  let low = 0;
  let high = matches.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (matches[middle]!.pageIndex < pageIndex) low = middle + 1;
    else high = middle;
  }
  return low;
}
