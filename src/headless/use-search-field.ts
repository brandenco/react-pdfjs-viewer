"use client";

import { useEffect, useState, type ChangeEvent, type KeyboardEvent } from "react";

import {
  useActionErrorReporter,
  useLabels,
  usePdfViewerState,
  usePdfViewerStore,
} from "./context.tsx";
import { useSearch, type Search } from "./hooks.ts";
import { isImeConfirmation } from "./keyboard.ts";
import type { SearchCountInfo } from "./labels.ts";

/** Props for the search `<input>`. Spread them; add your own label. */
export interface SearchFieldInputProps {
  type: "search";
  value: string;
  "aria-keyshortcuts": string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

export interface SearchFieldOptions {
  /** How long to wait after typing stops before searching, in ms. Default 250. */
  debounce?: number | undefined;
  /**
   * How long typing must have stopped before `announcement` speaks the result count, in
   * ms. Longer than `debounce`, so a screen reader doesn't read out a count for every
   * pause between keystrokes. Default 500.
   */
  announceDelay?: number | undefined;
  /** Called on Escape. Default: closes the search bar (`useSearch().setOpen(false)`). */
  onEscape?: (() => void) | undefined;
}

export interface SearchField {
  inputProps: SearchFieldInputProps;
  /**
   * Short result count for display: "3 / 12", "3 / 12+" while scanning, "No results".
   * Empty without a query. Set with the provider's `labels.searchCount`.
   */
  countLabel: string;
  /**
   * The same as a sentence for screen readers: "Result 3 of 12, still searching". Set
   * with the provider's `labels.searchCountSpoken`.
   */
  spokenCountLabel: string;
  /**
   * For an `aria-live` region: the spoken count once the search is done and typing has
   * stopped (`announceDelay`), otherwise empty, so screen readers aren't flooded while
   * the user types or the count climbs.
   */
  announcement: string;
  /** Everything `useSearch()` returns, for previous / next buttons and the like. */
  search: Search;
}

/**
 * A search-as-you-type field: searches after typing pauses, Enter / Shift+Enter go to
 * the next / previous match (ignoring Enter that confirms an input method's composition),
 * Escape closes. Follows searches your app starts (`useSearch().search()`). Also provides
 * the result count, for the eye and for screen readers.
 */
export function useSearchField(options: SearchFieldOptions = {}): SearchField {
  const { debounce = 250, announceDelay = 500 } = options;
  const search = useSearch();
  const [query, setQuery] = useState(search.query);
  const [isTyping, setIsTyping] = useState(false);
  const onEscape = options.onEscape ?? (() => search.setOpen(false));
  const labels = useLabels();

  const store = usePdfViewerStore();
  const reportActionError = useActionErrorReporter();
  // A new document (or the first one, if the user typed while it loaded) is searched
  // for what's in the field: loading a document clears the store's search.
  const doc = usePdfViewerState((state) => state.document);
  // Follow a search the app started (React's "adjust state while rendering" pattern). The
  // field's own searches change nothing here. A document closing also clears the store's
  // query; the text stays then, for the next document.
  const [storeQuery, setStoreQuery] = useState(search.query);
  if (search.query !== storeQuery) {
    setStoreQuery(search.query);
    if (search.query !== "" || doc !== null) setQuery(search.query);
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      const current = store.getState().search;
      // Already searched for this (the bar opened on an existing search, say): keep its
      // results and active match.
      if (current.query === query && current.status !== "idle") return;
      // Keep options the app set (case sensitivity, …) rather than resetting them.
      store
        .search(query, current.options)
        .catch((error: unknown) => reportActionError(error, "search"));
    }, debounce);
    return () => clearTimeout(timer);
    // `doc` isn't read here; a new document is what makes the search stale.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [query, debounce, store, doc, reportActionError]);

  useEffect(() => {
    if (!isTyping) return;
    const timer = setTimeout(() => setIsTyping(false), announceDelay);
    return () => clearTimeout(timer);
    // Each keystroke restarts the wait: `query` isn't read, but its change is the trigger.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [query, isTyping, announceDelay]);

  const count = searchCountInfo(search);
  const spoken = count ? labels.searchCountSpoken(count) : "";
  return {
    inputProps: {
      type: "search",
      value: query,
      "aria-keyshortcuts": "Enter Shift+Enter",
      onChange: (event) => {
        setQuery(event.target.value);
        setIsTyping(true);
      },
      onKeyDown: (event) => {
        if (event.key === "Escape") {
          onEscape();
        } else if (event.key === "Enter") {
          event.preventDefault();
          if (isImeConfirmation(event)) return;
          if (event.shiftKey) search.previous();
          else search.next();
        }
      },
    },
    countLabel: count ? labels.searchCount(count) : "",
    spokenCountLabel: spoken,
    announcement: search.status === "done" && !isTyping ? spoken : "",
    search,
  };
}

/** What the result count is built from, or `null` without a query (no count to show). */
function searchCountInfo(search: Search): SearchCountInfo | null {
  if (search.query.trim() === "") return null;
  return {
    current: search.activeIndex === -1 ? null : search.activeIndex + 1,
    total: search.matches.length,
    isSearching: search.status === "searching",
  };
}
