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
