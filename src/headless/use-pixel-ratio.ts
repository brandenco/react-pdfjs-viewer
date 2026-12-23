"use client";

import { useSyncExternalStore } from "react";

/**
 * The screen's device pixel ratio. Changes when the window moves to a screen with another
 * density, or the browser zooms, so canvases can be drawn again to stay sharp.
 */
export function usePixelRatio(): number {
  return useSyncExternalStore(subscribe, pixelRatio, () => 1);
}

function pixelRatio(): number {
  return window.devicePixelRatio || 1;
}

function subscribe(onChange: () => void): () => void {
  const controller = new AbortController();
  // A media query only tells when the ratio stops being the one it names, so each change
  // needs a new query.
  function watch(): void {
    matchMedia(`(resolution: ${pixelRatio()}dppx)`).addEventListener(
      "change",
      () => {
        watch();
        onChange();
      },
      { once: true, signal: controller.signal },
    );
  }
  watch();
  return () => controller.abort();
}
