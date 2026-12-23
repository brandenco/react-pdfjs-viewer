import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

import { readPageGeometry, type PageGeometry } from "./page-geometry.ts";
import { runtime } from "./runtime.ts";
import { yieldToMain } from "./schedule.ts";
import type { DocumentInitParameters, PdfSource } from "./types.ts";

/** Turns a `PdfSource` into the `url` / `data` part of pdf.js `getDocument()` options. */
export function toInitSource(source: PdfSource): DocumentInitParameters {
  if (typeof source === "string" || source instanceof URL) {
    return { url: source };
  }
  // pdf.js transfers (detaches) the buffer to its worker; copy so callers keep theirs.
  const bytes = source instanceof Uint8Array ? source : new Uint8Array(source);
  return { data: bytes.slice() };
}

/** The `.pdf` filename at the end of a URL source, if there is one. */
export function filenameFromSource(source: PdfSource): string | undefined {
  if (typeof source !== "string" && !(source instanceof URL)) {
    return undefined;
  }
  try {
    const url = new URL(source, runtime.location?.href);
    const name = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    return name.toLowerCase().endsWith(".pdf") ? name : undefined;
  } catch {
    return undefined;
  }
}

const PAGES_PER_BATCH = 64;

/**
 * Reads the geometry (size, view box, rotation) of every page, in batches, at background
 * priority so it never competes with rendering. The batch nearest to `currentPage()` goes
 * first, so in a very large document the pages being read don't wait for all the others.
 * Yields `[pageIndex, geometry]` pairs batch by batch.
 */
export async function* readPageGeometries(
  doc: PDFDocumentProxy,
  currentPage: () => number,
): AsyncGenerator<[pageIndex: number, geometry: PageGeometry][]> {
  const unread: number[] = []; // the first page of each batch
  for (let page = 1; page <= doc.numPages; page += PAGES_PER_BATCH) unread.push(page);

  while (unread.length > 0) {
    const first = takeNearest(unread, currentPage() - PAGES_PER_BATCH / 2);
    const last = Math.min(doc.numPages, first + PAGES_PER_BATCH - 1);

    const pages: Promise<PDFPageProxy>[] = [];
    for (let pageNumber = first; pageNumber <= last; pageNumber++) {
      pages.push(doc.getPage(pageNumber));
    }
    // Batches run one after another on purpose, to leave the worker free for visible pages.
    // oxlint-disable-next-line no-await-in-loop
    const loaded = await Promise.allSettled(pages);
    // A page that fails to load (a damaged page tree, say) keeps its estimated size; the
    // rest of the document stays viewable.
    const batch: [pageIndex: number, geometry: PageGeometry][] = [];
    for (const result of loaded) {
      if (result.status === "fulfilled") {
        batch.push([result.value.pageNumber - 1, readPageGeometry(result.value)]);
      }
    }
    yield batch;

    // oxlint-disable-next-line no-await-in-loop
    await yieldToMain("background");
  }
}

/** Removes and returns the number closest to `target`. */
function takeNearest(numbers: number[], target: number): number {
  let nearest = 0;
  for (let index = 1; index < numbers.length; index++) {
    if (Math.abs(numbers[index]! - target) < Math.abs(numbers[nearest]! - target)) nearest = index;
  }
  return numbers.splice(nearest, 1)[0]!;
}
