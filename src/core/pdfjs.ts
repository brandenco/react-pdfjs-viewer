/**
 * pdf.js is loaded lazily so importing this library never touches DOM-only globals
 * during SSR. Everything that needs the runtime goes through `loadPdfjs()`.
 */
import type * as PdfjsModule from "pdfjs-dist";

import { loadOnce } from "./load-once.ts";

export type Pdfjs = typeof PdfjsModule;

export const loadPdfjs: () => Promise<Pdfjs> = loadOnce(() => import("pdfjs-dist"));

/** pdf.js renders 1 PDF point as 1 CSS px at scale 1; real-world size needs 96/72. */
export const PDF_TO_CSS_UNITS: number = 96 / 72;
