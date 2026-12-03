import type { KeyboardEvent } from "react";

/**
 * Whether this Enter key press confirms text being composed with an input method
 * (Japanese, Chinese, Korean, …). Those presses must not trigger our own Enter action.
 */
export function isImeConfirmation(event: KeyboardEvent): boolean {
  // Safari clears `isComposing` before the confirming keydown reaches handlers, but
  // still reports the deprecated keyCode 229 ("processed by an input method") for it.
  // oxlint-disable-next-line typescript/no-deprecated
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

/** The modifier keys and key of a keyboard event, DOM or React. */
type KeyPress = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">;

/**
 * Whether this is plain Cmd+F or Ctrl+F. Other combinations are left alone: browsers and
 * apps use Cmd/Ctrl+Shift+F, Alt combinations and Ctrl+Cmd+F (full screen on macOS).
 */
export function isFindShortcut(event: KeyPress): boolean {
  return (
    event.metaKey !== event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    event.key.toLowerCase() === "f"
  );
}
