"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * The width inside the element's padding and scrollbar, in whole px, kept up to date as
 * it resizes. 0 until it's measured, and while `enabled` is false.
 */
export function useContentWidth(ref: RefObject<HTMLElement | null>, enabled: boolean): number {
  const [width, setWidth] = useState(0);

  // A layout effect, so the first measurement is in place before the first paint.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;

    function measure(target: HTMLElement): void {
      const style = getComputedStyle(target);
      const padding = parseFloat(style.paddingInlineStart) + parseFloat(style.paddingInlineEnd);
      // `clientWidth` leaves out the scrollbar; rounding down keeps the cache keys few.
      setWidth(Math.max(0, Math.floor(target.clientWidth - padding)));
    }
    measure(element);
    const observer = new ResizeObserver(() => measure(element));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, enabled]);

  return enabled ? width : 0;
}
