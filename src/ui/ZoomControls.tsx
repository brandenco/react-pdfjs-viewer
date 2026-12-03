"use client";

import type { ReactNode } from "react";

import type { ZoomPreset } from "../core/types.ts";
import { useZoom } from "../headless/hooks.ts";
import { withClassName, type StyleProps } from "./class-names.ts";
import { MinusIcon, PlusIcon } from "./icons.tsx";
import { useUiLabels } from "./labels.ts";
import { ToolbarButton } from "./ToolbarButton.tsx";

const ZOOM_PRESETS: { value: ZoomPreset; label: "fitPage" | "fitWidth" }[] = [
  { value: "page-fit", label: "fitPage" },
  { value: "page-width", label: "fitWidth" },
];

const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

/** Zoom out / in buttons around a select with the fit presets and common zoom levels. */
export function ZoomControls(props: StyleProps): ReactNode {
  const zoom = useZoom();
  const labels = useUiLabels();
  const formatPercent = (scale: number): string =>
    labels.zoomLevel({ percent: Math.round(scale * 100) });

  // The select's value is the preset name, or the scale as a string.
  const selectedValue = zoom.mode === "custom" ? String(zoom.scale) : zoom.mode;
  // A scale reached through the +/- buttons may not be in the list; show it anyway.
  const isUnlistedScale = zoom.mode === "custom" && !ZOOM_LEVELS.includes(zoom.scale);

  function onSelect(value: string): void {
    const preset = ZOOM_PRESETS.find((option) => option.value === value);
    if (preset) zoom.zoomTo(preset.value);
    else zoom.setScale(Number(value));
  }

  return (
    <div className={withClassName("rpv-zoom-controls", props.className)} style={props.style}>
      <ToolbarButton label={labels.zoomOut} disabled={!zoom.canZoomOut} onClick={zoom.zoomOut}>
        <MinusIcon />
      </ToolbarButton>

      <select
        className="rpv-select"
        aria-label={labels.zoom}
        value={selectedValue}
        onChange={(event) => onSelect(event.target.value)}
      >
        {ZOOM_PRESETS.map((preset) => (
          <option key={preset.value} value={preset.value}>
            {labels[preset.label]}
          </option>
        ))}
        {isUnlistedScale && <option value={String(zoom.scale)}>{formatPercent(zoom.scale)}</option>}
        {ZOOM_LEVELS.map((level) => (
          <option key={level} value={String(level)}>
            {formatPercent(level)}
          </option>
        ))}
      </select>

      <ToolbarButton label={labels.zoomIn} disabled={!zoom.canZoomIn} onClick={zoom.zoomIn}>
        <PlusIcon />
      </ToolbarButton>
    </div>
  );
}
