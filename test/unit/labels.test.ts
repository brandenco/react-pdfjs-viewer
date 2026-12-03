import { describe, expect, test } from "vitest";

import { defaultLabels } from "../../src/headless/labels.ts";
import { defaultUiLabels } from "../../src/ui/labels.ts";

describe("defaultLabels", () => {
  test("search counts, short and spoken", () => {
    const { searchCount, searchCountSpoken } = defaultLabels;
    const found = { current: 3, total: 12, isSearching: false };
    expect(searchCount(found)).toBe("3 / 12");
    expect(searchCountSpoken(found)).toBe("Result 3 of 12");

    const scanning = { ...found, isSearching: true };
    expect(searchCount(scanning)).toBe("3 / 12+");
    expect(searchCountSpoken(scanning)).toBe("Result 3 of 12, still searching");

    const noneActive = { current: null, total: 12, isSearching: false };
    expect(searchCount(noneActive)).toBe("– / 12");
    expect(searchCountSpoken(noneActive)).toBe("12 results");

    const empty = { current: null, total: 0, isSearching: false };
    expect(searchCount(empty)).toBe("No results");
    expect(searchCountSpoken(empty)).toBe("No results");
    expect(searchCount({ ...empty, isSearching: true })).toBe("…");
    expect(searchCountSpoken({ ...empty, isSearching: true })).toBe("Searching");
  });

  test("thumbnails name the page label and, when it differs, the page number", () => {
    expect(defaultLabels.thumbnail({ label: "4", pageNumber: 4 })).toBe("Page 4");
    expect(defaultLabels.thumbnail({ label: "iv", pageNumber: 4 })).toBe("Page iv (4)");
  });

  test("page count next to the page field", () => {
    expect(defaultLabels.pageCount({ pageNumber: 3, pageCount: 40, hasLabels: false })).toBe(
      "of 40",
    );
    expect(defaultLabels.pageCount({ pageNumber: 3, pageCount: 40, hasLabels: true })).toBe(
      "(3 of 40)",
    );
  });

  test("messages with values", () => {
    expect(defaultLabels.page({ pageNumber: 7 })).toBe("Page 7");
    expect(defaultLabels.loadError({ error: new Error("Invalid PDF structure.") })).toBe(
      "This document couldn’t be opened. Invalid PDF structure.",
    );
    expect(defaultUiLabels.zoomLevel({ percent: 150 })).toBe("150%");
    expect(defaultUiLabels.printProgress({ pagesRendered: 3, pageCount: 40 })).toBe(
      "Preparing to print: page 3 of 40",
    );
    expect(defaultUiLabels.outlineSubsections({ title: "Intro" })).toBe("Subsections of Intro");
  });
});
