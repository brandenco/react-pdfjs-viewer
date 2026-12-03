import { describe, expect, test } from "vitest";

import { isFindShortcut } from "../../src/headless/keyboard.ts";

const none = { metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

describe("isFindShortcut", () => {
  test("plain Cmd+F and Ctrl+F, in either case", () => {
    expect(isFindShortcut({ ...none, key: "f", metaKey: true })).toBe(true);
    expect(isFindShortcut({ ...none, key: "f", ctrlKey: true })).toBe(true);
    expect(isFindShortcut({ ...none, key: "F", ctrlKey: true })).toBe(true);
  });

  test("not with Shift, Alt, or both Cmd and Ctrl", () => {
    expect(isFindShortcut({ ...none, key: "F", metaKey: true, shiftKey: true })).toBe(false);
    expect(isFindShortcut({ ...none, key: "f", ctrlKey: true, altKey: true })).toBe(false);
    expect(isFindShortcut({ ...none, key: "f", metaKey: true, altKey: true })).toBe(false);
    expect(isFindShortcut({ ...none, key: "f", metaKey: true, ctrlKey: true })).toBe(false);
  });

  test("not F alone, or another key", () => {
    expect(isFindShortcut({ ...none, key: "f" })).toBe(false);
    expect(isFindShortcut({ ...none, key: "g", ctrlKey: true })).toBe(false);
  });
});
