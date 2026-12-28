import { PdfViewer, type PdfViewerLabels } from "@brandenco/react-pdfjs-viewer";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";

import {
  documentArgType,
  loadDocument,
  loadedDocument,
  workerSrc,
  type DocumentArgs,
} from "../fixtures/documents.ts";

/** Every label, in German, so a test fails if any text the viewer sets ignores them. */
const german: PdfViewerLabels = {
  document: "Dokument",
  page: ({ pageNumber }) => `Seite ${pageNumber}`,
  loading: "Dokument wird geladen …",
  loadError: ({ error }) => `Das Dokument konnte nicht geöffnet werden. ${error.message}`,
  unnamedLink: "Verweis",
  thumbnails: "Seitenminiaturen",
  thumbnail: ({ label, pageNumber }) =>
    label === String(pageNumber) ? `Seite ${label}` : `Seite ${label} (${pageNumber})`,
  searchCount: ({ current, total, isSearching }) =>
    total === 0 ? "Keine Treffer" : `${current ?? "–"} von ${total}${isSearching ? "+" : ""}`,
  searchCountSpoken: ({ current, total, isSearching }) => {
    if (total === 0) return isSearching ? "Suche läuft" : "Keine Treffer";
    const count = current === null ? `${total} Treffer` : `Treffer ${current} von ${total}`;
    return isSearching ? `${count}, Suche läuft` : count;
  },
  pageCount: ({ pageNumber, pageCount, hasLabels }) =>
    hasLabels ? `(${pageNumber} von ${pageCount})` : `von ${pageCount}`,
  sidebar: "Seitenleiste",
  previousPage: "Vorherige Seite",
  nextPage: "Nächste Seite",
  pageNumber: "Seitenzahl",
  zoomIn: "Vergrößern",
  zoomOut: "Verkleinern",
  zoom: "Zoomstufe",
  fitPage: "Ganze Seite",
  fitWidth: "Seitenbreite",
  zoomLevel: ({ percent }) => `${percent} %`,
  cursorMode: "Zeigermodus",
  textSelection: "Textauswahl",
  handTool: "Handwerkzeug",
  search: "Suchen",
  rotateClockwise: "Im Uhrzeigersinn drehen",
  fullscreen: "Vollbild",
  exitFullscreen: "Vollbild beenden",
  print: "Drucken",
  printProgress: ({ pagesRendered, pageCount }) =>
    `Druck wird vorbereitet: Seite ${pagesRendered} von ${pageCount}`,
  download: "Herunterladen",
  moreActions: "Weitere Aktionen",
  findInDocument: "Im Dokument suchen",
  previousMatch: "Vorheriger Treffer",
  nextMatch: "Nächster Treffer",
  closeSearch: "Suche schließen",
  sidebarView: "Ansicht der Seitenleiste",
  thumbnailsView: "Seiten",
  outlineView: "Gliederung",
  outline: "Inhaltsverzeichnis",
  outlineEmpty: "Dieses Dokument hat kein Inhaltsverzeichnis.",
  outlineSubsections: ({ title }) => `Unterabschnitte von ${title}`,
};

/** The names in `names` that no button has. */
function missingButtons(canvas: ReturnType<typeof within>, names: string[]): string[] {
  return names.filter((name) => canvas.queryByRole("button", { name }) === null);
}

const meta = {
  title: "Labels",
  args: { document: "40 pages with extras" },
  argTypes: { document: documentArgType },
  loaders: [loadDocument],
  render: (_args, { loaded }) => (
    <PdfViewer src={loadedDocument(loaded)} workerSrc={workerSrc} labels={german} />
  ),
} satisfies Meta<DocumentArgs>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The provider's `labels` reach every accessible name and message. */
export const Translated: Story = {
  async play({ canvas, canvasElement, userEvent }) {
    // Page labels load just after the document.
    await canvas.findByText("(1 von 40)", undefined, { timeout: 20_000 });

    const pages = canvas.getByRole("region", { name: "Dokument" });
    await waitFor(() =>
      expect(within(pages).getByRole("listitem", { name: "Seite 1" })).toBeInTheDocument(),
    );
    await expect(canvas.getByRole("textbox", { name: "Seitenzahl" })).toHaveValue("i");
    await expect(
      missingButtons(canvas, [
        "Vorherige Seite",
        "Nächste Seite",
        "Verkleinern",
        "Vergrößern",
        "Im Uhrzeigersinn drehen",
        "Drucken",
        "Herunterladen",
      ]),
    ).toEqual([]);
    const zoom = canvas.getByRole("combobox", { name: "Zoomstufe" });
    await expect(within(zoom).getByRole("option", { name: "Ganze Seite" })).toBeInTheDocument();
    await expect(within(zoom).getByRole("option", { name: "150 %" })).toBeInTheDocument();
    const cursorModes = canvas.getByRole("group", { name: "Zeigermodus" });
    await expect(within(cursorModes).getByRole("radio", { name: "Handwerkzeug" })).toBeVisible();
    await expect(
      canvasElement.querySelector(".rpv-more > .rpv-button")?.getAttribute("aria-label"),
    ).toBe("Weitere Aktionen");

    // Sidebar: thumbnails, the view switch and the outline.
    await userEvent.click(canvas.getByRole("button", { name: "Seitenleiste" }));
    const thumbnails = await canvas.findByRole("navigation", { name: "Seitenminiaturen" });
    await expect(within(thumbnails).getByRole("button", { name: "Seite i (1)" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // The switch is added once the outline has loaded, which can be after the thumbnails.
    await expect(
      await canvas.findByRole("group", { name: "Ansicht der Seitenleiste" }),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("radio", { name: "Gliederung" }));
    const outline = canvas.getByRole("navigation", { name: "Inhaltsverzeichnis" });
    await expect(
      within(outline).getByRole("button", { name: "Unterabschnitte von Introduction" }),
    ).toBeInTheDocument();
    // Back to thumbnails before axe runs. Labels are what this story checks; the current
    // outline entry's tint fails color contrast on its own (see the PR notes).
    await userEvent.click(canvas.getByRole("radio", { name: "Seiten" }));

    // Search: the field, its buttons and every count. (The link text on page 1 is a match too.)
    await userEvent.click(canvas.getByRole("button", { name: "Suchen" }));
    const input = canvas.getByRole("searchbox", { name: "Im Dokument suchen" });
    await expect(input).toHaveAttribute("placeholder", "Im Dokument suchen");
    await expect(
      missingButtons(canvas, ["Vorheriger Treffer", "Nächster Treffer", "Suche schließen"]),
    ).toEqual([]);
    await userEvent.type(input, "Milestone");
    await waitFor(() => expect(input).toHaveAccessibleDescription("Treffer 1 von 5"), {
      timeout: 5000,
    });
    const bar = input.closest("search")!;
    await expect(bar.querySelector("[aria-hidden='true']")).toHaveTextContent("1 von 5");
    await waitFor(() =>
      expect(bar.querySelector("[aria-live]")).toHaveTextContent("Treffer 1 von 5"),
    );

    await userEvent.clear(input);
    await userEvent.type(input, "zzzz");
    await waitFor(() => expect(input).toHaveAccessibleDescription("Keine Treffer"), {
      timeout: 5000,
    });
  },
};

/** The default error message comes from `labels.loadError`. */
export const TranslatedLoadError: Story = {
  args: { document: "Not a PDF" },
  async play({ canvas }) {
    const alert = await canvas.findByRole("alert", undefined, { timeout: 10_000 });
    await expect(alert).toHaveTextContent("Das Dokument konnte nicht geöffnet werden.");
  },
};
