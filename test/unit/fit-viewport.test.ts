import { describe, expect, test } from "vitest";

import { createFitViewport } from "../../src/headless/fit-viewport.ts";

const SCROLLBAR = 15;

/** An element 800 px wide and 600 px high, whose vertical scrollbar takes up space. */
function scrollBox(hasScrollbar: boolean, offsetHeight = 600) {
  return {
    offsetWidth: 800,
    offsetHeight,
    clientWidth: hasScrollbar ? 800 - SCROLLBAR : 800,
    clientHeight: offsetHeight,
  };
}

/** For a page fitted to this width: at the full 800 px it's just too high for the element. */
function needsScrollbar(width: number): boolean {
  return width * 0.755 > 600;
}

describe("createFitViewport", () => {
  test("settles when the fitted size decides whether there is a scrollbar", () => {
    const viewport = createFitViewport();
    const widths: number[] = [];
    let hasScrollbar = false;
    for (let resize = 0; resize < 6; resize++) {
      const { width } = viewport.measure(scrollBox(hasScrollbar));
      widths.push(width);
      hasScrollbar = needsScrollbar(width);
    }
    expect(widths).toEqual([800, 785, 785, 785, 785, 785]);
  });

  test("measures afresh when the element resizes, and after a reset", () => {
    const viewport = createFitViewport();
    viewport.measure(scrollBox(true));
    expect(viewport.measure(scrollBox(false)).width).toBe(785);
    expect(viewport.measure(scrollBox(false, 700))).toEqual({ width: 800, height: 700 });

    viewport.measure(scrollBox(true, 700));
    viewport.reset();
    expect(viewport.measure(scrollBox(false, 700)).width).toBe(800);
  });
});
