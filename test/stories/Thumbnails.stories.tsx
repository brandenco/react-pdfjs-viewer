import {
  PdfPages,
  PdfThumbnails,
  PdfViewerProvider,
  type PdfThumbnailsProps,
} from "@brandenco/react-pdfjs-viewer/headless";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { expect, waitFor } from "storybook/test";

import {
  documentArgType,
  loadDocument,
  loadedDocument,
  workerSrc,
  type DocumentArgs,
} from "../fixtures/documents.ts";

type ThumbnailStoryArgs = DocumentArgs & { thumbnails: PdfThumbnailsProps };

/** `<PdfThumbnails>` beside the pages, in a sidebar the story sizes. */
const meta = {
  title: "Thumbnails (headless)",
  args: { document: "40 pages", thumbnails: {} },
  argTypes: { document: documentArgType, thumbnails: { control: false } },
  loaders: [loadDocument],
  render: ({ thumbnails }, { loaded }) => (
    <PdfViewerProvider src={loadedDocument(loaded)} workerSrc={workerSrc}>
      <div style={{ display: "flex", height: "100%" }}>
        <PdfThumbnails {...thumbnails} style={{ width: 200, flex: "none", padding: 16 }} />
        <PdfPages style={{ flex: 1 }} />
      </div>
    </PdfViewerProvider>
  ),
} satisfies Meta<ThumbnailStoryArgs>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * `thumbnailClassName` and `thumbnailStyle` reach each thumbnail button, with its state,
 * so class-based styling (StyleX, Tailwind) can mark the current page.
 */
export const PerThumbnailStyling: Story = {
  args: {
    thumbnails: {
      thumbnailClassName: ({ isCurrent }) => (isCurrent ? "app-thumb app-current" : "app-thumb"),
      thumbnailStyle: ({ pageNumber }): CSSProperties & Record<`--${string}`, string> => ({
        "--page": String(pageNumber),
      }),
    },
  },
  async play({ canvas, userEvent }) {
    const first = await canvas.findByRole("button", { name: "Page 1" }, { timeout: 20_000 });
    await expect(first).toHaveClass("rpv-thumbnail", "app-thumb", "app-current");
    await expect(first.style.getPropertyValue("--page")).toBe("1");

    const second = canvas.getByRole("button", { name: "Page 2" });
    await expect(second).toHaveClass("rpv-thumbnail", "app-thumb");
    await expect(second).not.toHaveClass("app-current");

    await userEvent.click(second);
    await waitFor(() => expect(second).toHaveClass("app-current"));
    await expect(first).not.toHaveClass("app-current");
  },
};

/** A string `thumbnailClassName` goes on every thumbnail. */
export const StaticThumbnailClass: Story = {
  args: { thumbnails: { thumbnailClassName: "app-thumb" } },
  async play({ canvas }) {
    const first = await canvas.findByRole("button", { name: "Page 1" }, { timeout: 20_000 });
    await expect(first).toHaveClass("rpv-thumbnail", "app-thumb");
    await expect(canvas.getByRole("button", { name: "Page 2" })).toHaveClass("app-thumb");
  },
};

/** The width of the first thumbnail's image, and the list's width inside its padding. */
function measure(canvasElement: HTMLElement): { image: number; available: number } {
  const list = canvasElement.querySelector<HTMLElement>(".rpv-thumbnails")!;
  const image = list.querySelector<HTMLElement>(".rpv-thumbnail-image");
  const padding = parseFloat(getComputedStyle(list).paddingInlineStart) * 2;
  return {
    image: image?.getBoundingClientRect().width ?? 0,
    available: Math.floor(list.clientWidth - padding),
  };
}

/** `width="auto"` fills the list inside its padding, and follows it as it resizes. */
export const AutoWidth: Story = {
  args: { thumbnails: { width: "auto" } },
  async play({ canvas, canvasElement }) {
    await canvas.findByRole("button", { name: "Page 1" }, { timeout: 20_000 });
    const before = measure(canvasElement);
    await expect(before.available).toBeGreaterThan(100);
    await expect(before.image).toBe(before.available);

    canvasElement.querySelector<HTMLElement>(".rpv-thumbnails")!.style.width = "320px";
    await waitFor(async () => {
      const after = measure(canvasElement);
      await expect(after.available).toBeGreaterThan(before.available);
      await expect(after.image).toBe(after.available);
    });
  },
};

/** The accessible name of the first thumbnail in view. */
function firstInView(list: HTMLElement): string | null | undefined {
  const listTop = list.getBoundingClientRect().top;
  return [...list.querySelectorAll("button")]
    .find((thumbnail) => thumbnail.getBoundingClientRect().bottom > listTop)
    ?.getAttribute("aria-label");
}

/** Resizing the list keeps the thumbnails the user scrolled to, not the current page's. */
export const KeepsScrollPosition: Story = {
  args: { thumbnails: { width: "auto" } },
  async play({ canvas, canvasElement }) {
    await canvas.findByRole("button", { name: "Page 1" }, { timeout: 20_000 });
    const list = canvasElement.querySelector<HTMLElement>(".rpv-thumbnails")!;
    const before = measure(canvasElement);
    list.scrollTop = 4000;
    await waitFor(() => expect(firstInView(list)).toMatch(/^Page 1\d$/));
    const wasFirst = firstInView(list);

    list.style.width = "260px";
    await waitFor(() => expect(measure(canvasElement).image).toBeGreaterThan(before.image));
    await expect(firstInView(list)).toBe(wasFirst);
  },
};
