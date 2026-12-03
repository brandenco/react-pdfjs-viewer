import {
  PdfPages,
  PdfViewerProvider,
  usePageNavigation,
  useZoom,
  type PdfViewerProviderProps,
} from "@brandenco/react-pdfjs-viewer/headless";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type ReactNode } from "react";
import { expect, waitFor } from "storybook/test";

import { getDocument, workerSrc } from "../fixtures/documents.ts";

/** Every scale the viewer showed, in order, without repeats. */
const scaleLog: number[] = [];

function ViewReadout(): ReactNode {
  const { scale } = useZoom();
  const { currentPage, numPages } = usePageNavigation();
  useEffect(() => {
    if (scaleLog.at(-1) !== scale) scaleLog.push(scale);
  }, [scale]);
  return (
    <p>
      <output aria-label="Scale">{scale}</output> <output aria-label="Page">{currentPage}</output>{" "}
      <output aria-label="Page count">{numPages}</output>
    </p>
  );
}

type View = Pick<PdfViewerProviderProps, "src" | "initialScale" | "initialPage">;

/** Opens one document, then another with different `initialScale` and `initialPage`. */
function TwoDocuments(): ReactNode {
  const [view, setView] = useState<View>({
    src: getDocument("3 pages"),
    initialScale: 1.25,
    initialPage: 2,
  });
  return (
    <PdfViewerProvider {...view} workerSrc={workerSrc}>
      <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        <button
          type="button"
          onClick={() =>
            setView({ src: getDocument("40 pages"), initialScale: 0.5, initialPage: 30 })
          }
        >
          Open the next document
        </button>
        <ViewReadout />
        <PdfPages style={{ flex: 1 }} />
      </div>
    </PdfViewerProvider>
  );
}

const meta = {
  title: "Provider",
  render: () => <TwoDocuments />,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * `initialScale` and `initialPage` are read on every load, so the next document opens
 * where the new props say, without the app re-applying them after the load.
 */
export const InitialViewPerDocument: Story = {
  async play({ canvas, userEvent }) {
    await waitFor(() => expect(canvas.getByLabelText("Page count")).toHaveTextContent("3"), {
      timeout: 20_000,
    });
    await expect(canvas.getByLabelText("Scale")).toHaveTextContent("1.25");
    await expect(canvas.getByLabelText("Page")).toHaveTextContent("2");

    scaleLog.length = 0;
    await userEvent.click(canvas.getByRole("button", { name: "Open the next document" }));
    await waitFor(() => expect(canvas.getByLabelText("Page count")).toHaveTextContent("40"), {
      timeout: 20_000,
    });
    await expect(canvas.getByLabelText("Page")).toHaveTextContent("30");
    await expect(canvas.getByLabelText("Scale")).toHaveTextContent("0.5");
    // Straight to the new scale: the old one isn't re-applied first.
    await expect(scaleLog).toEqual([0.5]);
  },
};
