"use client";

import { useId, type ReactNode } from "react";

import type { CursorMode } from "../core/types.ts";
import { useCursorMode } from "../headless/hooks.ts";
import { withClassName, type StyleProps } from "./class-names.ts";
import { HandIcon, TextCursorIcon } from "./icons.tsx";
import { useUiLabels } from "./labels.ts";

const CURSOR_MODES: { mode: CursorMode; label: "textSelection" | "handTool"; icon: ReactNode }[] = [
  { mode: "text", label: "textSelection", icon: <TextCursorIcon /> },
  { mode: "hand", label: "handTool", icon: <HandIcon /> },
];

/**
 * A segmented control for picking the cursor mode. It's a one-of-several choice, so it
 * is a radio group (native radios): one Tab stop, arrow keys switch modes, and screen
 * readers announce "Text selection, radio button, 1 of 2, checked".
 */
export function CursorModeSwitch(props: StyleProps): ReactNode {
  const cursor = useCursorMode();
  const groupName = useId();
  const labels = useUiLabels();

  return (
    <fieldset className={withClassName("rpv-segmented", props.className)} style={props.style}>
      <legend className="rpv-visually-hidden">{labels.cursorMode}</legend>
      {CURSOR_MODES.map(({ mode, label, icon }) => (
        <label key={mode} className="rpv-segment" title={labels[label]}>
          <input
            className="rpv-visually-hidden"
            type="radio"
            aria-label={labels[label]}
            name={groupName}
            value={mode}
            checked={cursor.mode === mode}
            onChange={() => cursor.setMode(mode)}
          />
          {icon}
        </label>
      ))}
    </fieldset>
  );
}
