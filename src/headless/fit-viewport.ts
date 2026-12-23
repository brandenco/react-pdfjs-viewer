/** The parts of an element that say how much room its content has. */
type ScrollBox = Pick<HTMLElement, "offsetWidth" | "offsetHeight" | "clientWidth" | "clientHeight">;

/** Measures the room for a fit zoom. */
export interface FitViewport {
  measure(box: ScrollBox): { width: number; height: number };
  /** Forgets the space reserved so far, when the document or the zoom mode changes. */
  reset(): void;
}

/**
 * The room for a fit zoom, which settles even though the zoom decides whether there are
 * scrollbars. Where scrollbars take up space, fitting a page can make one appear, which
 * leaves less room, for a smaller page, without a scrollbar, which leaves more room, and so
 * on forever. So space a scrollbar has taken stays reserved until the element resizes.
 */
export function createFitViewport(): FitViewport {
  let outer = "";
  let width = Infinity;
  let height = Infinity;

  function reset(): void {
    width = Infinity;
    height = Infinity;
  }

  return {
    reset,
    measure(box) {
      const currentOuter = `${box.offsetWidth}x${box.offsetHeight}`;
      if (currentOuter !== outer) reset();
      outer = currentOuter;
      width = Math.min(width, box.clientWidth);
      height = Math.min(height, box.clientHeight);
      return { width, height };
    },
  };
}
