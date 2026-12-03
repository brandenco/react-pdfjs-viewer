"use client";

import { useEffect, useRef, type RefObject } from "react";

import { usePdfViewerStore } from "./context.tsx";
import { isFindShortcut } from "./keyboard.ts";

/**
 * Cmd+F / Ctrl+F while focus is inside `target` calls `onFind` instead of opening the
 * browser's find bar. By default it opens the search bar (`useSearch().setOpen(true)`).
 * Only the plain shortcut: with Shift or Alt held, the key press is left to the browser
 * and the app.
 */
export function useFindShortcut(target: RefObject<HTMLElement | null>, onFind?: () => void): void {
  const store = usePdfViewerStore();
  const onFindRef = useRef(onFind);
  useEffect(() => {
    onFindRef.current = onFind;
  });

  useEffect(() => {
    const element = target.current;
    if (!element) return;

    function onKeyDown(event: KeyboardEvent): void {
      if (isFindShortcut(event)) {
        event.preventDefault();
        if (onFindRef.current) onFindRef.current();
        else store.setSearchOpen(true);
      }
    }
    element.addEventListener("keydown", onKeyDown);
    return () => element.removeEventListener("keydown", onKeyDown);
  }, [target, store]);
}
