"use client";

import { useMemo } from "react";

import { useLabelOverrides } from "../headless/context.tsx";
import type { PdfViewerUiLabels } from "../headless/labels.ts";

/** The English text of the UI components. */
export const defaultUiLabels: PdfViewerUiLabels = {
  sidebar: "Sidebar",
  previousPage: "Previous page",
  nextPage: "Next page",
  pageNumber: "Page number",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  zoom: "Zoom",
  fitPage: "Fit page",
  fitWidth: "Fit width",
  zoomLevel: ({ percent }) => `${percent}%`,
  cursorMode: "Cursor mode",
  textSelection: "Text selection",
  handTool: "Hand tool",
  search: "Search",
  rotateClockwise: "Rotate clockwise",
  fullscreen: "Full screen",
  exitFullscreen: "Exit full screen",
  print: "Print",
  printProgress: ({ pagesRendered, pageCount }) =>
    `Preparing to print: page ${pagesRendered} of ${pageCount}`,
  download: "Download",
  moreActions: "More actions",
  findInDocument: "Find in document",
  previousMatch: "Previous match",
  nextMatch: "Next match",
  closeSearch: "Close search",
  sidebarView: "Sidebar view",
  thumbnailsView: "Pages",
  outlineView: "Outline",
  outline: "Outline",
  outlineEmpty: "This document has no outline.",
  outlineSubsections: ({ title }) => `Subsections of ${title}`,
};

/** The UI components' text: the provider's `labels` over the English defaults. */
export function useUiLabels(): PdfViewerUiLabels {
  const overrides = useLabelOverrides();
  return useMemo(() => ({ ...defaultUiLabels, ...overrides }), [overrides]);
}
