import {
  PdfPages,
  PdfViewerProvider,
  useOutline,
  useOutlineEntry,
  usePageNavigation,
  usePdfViewerStore,
  useSearch,
  useZoom,
  type OutlineItem,
  type Outline,
  type PdfViewerAction,
  type PdfViewerProviderProps,
} from "@brandenco/react-pdfjs-viewer/headless";
import { DownloadButton, PdfSearchBar, PdfViewerShell } from "@brandenco/react-pdfjs-viewer/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type ReactNode } from "react";
import { expect, fn, spyOn, waitFor } from "storybook/test";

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

/** Makes the store's search, download and outline navigation fail. */
function BreakActions(): ReactNode {
  const store = usePdfViewerStore();
  useEffect(() => {
    const spies = [
      // Only searches for something: the field also runs an empty one when it mounts.
      spyOn(store, "search").mockImplementation((query) =>
        query ? Promise.reject(new Error("search failed")) : Promise.resolve(),
      ),
      spyOn(store, "download").mockRejectedValue(new Error("download failed")),
      spyOn(store, "goToDestination").mockRejectedValue(new Error("navigation failed")),
    ];
    return () => spies.forEach((spy) => spy.mockRestore());
  }, [store]);
  return null;
}

/** An outline entry as a plain button, built on `useOutlineEntry`. */
function OutlineButton(props: { outline: Outline; item: OutlineItem }): ReactNode {
  const entry = useOutlineEntry(props.outline, props.item);
  return (
    <button type="button" onClick={entry.select}>
      {props.item.title}
    </button>
  );
}

function FirstOutlineEntry(): ReactNode {
  const outline = useOutline();
  const [first] = outline.items;
  return first ? <OutlineButton outline={outline} item={first} /> : null;
}

const onActionError = fn<(error: Error, action: PdfViewerAction) => void>();

function FailingActions(props: Pick<PdfViewerProviderProps, "onActionError">): ReactNode {
  return (
    <PdfViewerProvider
      src={getDocument("40 pages with extras")}
      workerSrc={workerSrc}
      onActionError={props.onActionError}
    >
      <BreakActions />
      <PdfViewerShell>
        <div>
          <DownloadButton />
          <FirstOutlineEntry />
        </div>
        <PdfSearchBar onClose={() => {}} />
        <PdfPages />
      </PdfViewerShell>
    </PdfViewerProvider>
  );
}

/** Failed searches, outline navigation and UI actions go to `onActionError`. */
export const ActionErrors: Story = {
  render: () => <FailingActions onActionError={onActionError} />,
  async play({ canvas, userEvent }) {
    onActionError.mockClear();
    const entry = await canvas.findByRole("button", { name: "Introduction" }, { timeout: 20_000 });

    await userEvent.type(canvas.getByRole("searchbox"), "Milestone");
    await waitFor(() =>
      expect(onActionError).toHaveBeenCalledWith(new Error("search failed"), "search"),
    );

    await userEvent.click(entry);
    await waitFor(() =>
      expect(onActionError).toHaveBeenCalledWith(new Error("navigation failed"), "outline"),
    );

    await userEvent.click(canvas.getByRole("button", { name: "Download" }));
    await waitFor(() =>
      expect(onActionError).toHaveBeenCalledWith(new Error("download failed"), "download"),
    );
  },
};

/** Without `onActionError`, a failed action goes to the global `reportError`. */
export const ActionErrorsWithoutHandler: Story = {
  render: () => <FailingActions />,
  async play({ canvas, userEvent }) {
    const reported = spyOn(globalThis, "reportError").mockImplementation(() => {});
    try {
      await canvas.findByRole("button", { name: "Introduction" }, { timeout: 20_000 });
      await userEvent.click(canvas.getByRole("button", { name: "Download" }));
      await waitFor(() => expect(reported).toHaveBeenCalledWith(new Error("download failed")));
    } finally {
      reported.mockRestore();
    }
  },
};

/** An app's failing `onDocumentLoad` is reported, and the document opens all the same. */
export const FailingLoadCallback: Story = {
  render: () => (
    <PdfViewerProvider
      src={getDocument("3 pages")}
      workerSrc={workerSrc}
      onDocumentLoad={() => {
        throw new Error("app bug");
      }}
    >
      <PdfPages />
    </PdfViewerProvider>
  ),
  async play({ canvas }) {
    const reported = spyOn(globalThis, "reportError").mockImplementation(() => {});
    try {
      await canvas.findByRole("listitem", { name: "Page 1" }, { timeout: 20_000 });
      await expect(canvas.queryByRole("alert")).not.toBeInTheDocument();
      await expect(reported).toHaveBeenCalledExactlyOnceWith(new Error("app bug"));
    } finally {
      reported.mockRestore();
    }
  },
};

/** Opens the search bar and searches in one go, then searches for something else. */
function SearchFromApp(): ReactNode {
  const { setOpen, search } = useSearch();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          search("Milestone").catch(reportError);
        }}
      >
        Find milestones
      </button>
      <button type="button" onClick={() => void search("Page 3 of").catch(reportError)}>
        Find page 3
      </button>
    </>
  );
}

/** The search bar shows, and doesn't replace, a search the app started. */
export const SearchStartedByApp: Story = {
  render: () => (
    <PdfViewerProvider src={getDocument("40 pages")} workerSrc={workerSrc}>
      <PdfViewerShell>
        <SearchFromApp />
        <PdfSearchBar debounce={50} />
        <PdfPages />
      </PdfViewerShell>
    </PdfViewerProvider>
  ),
  async play({ canvas, userEvent }) {
    await canvas.findByRole("listitem", { name: "Page 1" }, { timeout: 20_000 });
    await userEvent.click(canvas.getByRole("button", { name: "Find milestones" }));
    const input = canvas.getByRole("searchbox");
    await waitFor(() => expect(input).toHaveAccessibleDescription("Result 1 of 4"));
    // Longer than the field's own debounce: its first search must not be for nothing.
    await new Promise((resolve) => setTimeout(resolve, 150));
    await expect(input).toHaveValue("Milestone");
    await expect(input).toHaveAccessibleDescription("Result 1 of 4");

    await userEvent.click(canvas.getByRole("button", { name: "Find page 3" }));
    await waitFor(() => expect(input).toHaveAccessibleDescription("Result 1 of 1"));
    await expect(input).toHaveValue("Page 3 of");
  },
};
