/**
 * Text normalization for search, so a query matches text that looks the same but is
 * encoded differently, the way pdf.js' own find controller does:
 *
 * - Compatibility characters (NFKC): ligatures ("ﬁ" → "fi"), full-width letters
 *   ("ＰＤＦ" → "PDF"), non-breaking spaces, and so on.
 * - Optionally, accents: "café" and "cafe" match each other.
 * - Typographic punctuation matches what people type: curly quotes, the Unicode hyphen
 *   and the fraction slash ("½" → "1/2").
 * - Soft hyphens are dropped, and a word hyphenated at a line end is joined
 *   ("exam-⏎ple" → "example"). Any other hyphen at a line end is kept, without the break
 *   ("COVID-⏎19" → "COVID-19").
 * - A line break after a Chinese or Japanese character is dropped, since those scripts
 *   don't put a space there.
 *
 * The page text is normalized together with a map back to the original text, so a
 * match found in the normalized text highlights the right characters on the page.
 */

export interface NormalizeOptions {
  /** Remove accents (combining diacritical marks) from Latin, Greek and Cyrillic letters. */
  readonly ignoreDiacritics: boolean;
}

export interface NormalizedText {
  readonly text: string;
  /** The range in the original text that a `[start, end)` range of `text` came from. */
  toOriginal(start: number, end: number): { start: number; end: number };
}

/** Hyphens that can split a word at the end of a line. */
const LINE_END_HYPHENS = new Set(["-", "‐", "­"]);
const SOFT_HYPHEN = "­";
/**
 * Combining Diacritical Marks: the accents of Latin, Greek and Cyrillic. Marks in other
 * scripts (Devanagari vowel signs, Hebrew points, …) change the letter, so they're kept.
 */
const DIACRITICS = /[̀-ͯ]/g;
const COMBINING_MARK = /\p{M}/u;
const LETTER = /\p{L}/u;
const LOWERCASE = /\p{Ll}/u;
const UPPERCASE = /\p{Lu}/u;
/** Punctuation NFKC leaves alone, and what people type for it. */
const TYPED_PUNCTUATION: Readonly<Record<string, string>> = {
  "\u2010": "-",
  "\u2018": "'",
  "\u2019": "'",
  "\u201A": "'",
  "\u201B": "'",
  "\u201C": '"',
  "\u201D": '"',
  "\u201E": '"',
  "\u201F": '"',
  "\u2044": "/", // what NFKC turns "½" into: 1, fraction slash, 2
};
const TYPOGRAPHIC = /[\u2010\u2018-\u201F\u2044]/g;
const CJK_AT_END = /[\p{Ideographic}\u3040-\u30FF]$/u;
/** Anything normalization could change: non-ASCII characters, or a hyphen ending a line. */
const MAY_NEED_NORMALIZING = /[\u0080-\uFFFF]|-\n/;

/** Normalizes `original`, keeping a map from normalized offsets back to original ones. */
export function normalizeText(original: string, options: NormalizeOptions): NormalizedText {
  if (!MAY_NEED_NORMALIZING.test(original)) return identity(original);

  let text = "";
  const offsets = new OffsetMap();
  /** Adds `original.slice(start, end)`, or what it normalizes to. */
  const emit = (start: number, end: number, output?: string): void => {
    const isOneForOne = output === undefined || (output.length === 1 && end - start === 1);
    offsets.add(text.length, start, end, isOneForOne);
    text += output ?? original.slice(start, end);
  };

  let index = 0;
  while (index < original.length) {
    const plainEnd = plainRunEnd(original, index);
    if (plainEnd > index) {
      emit(index, plainEnd);
      index = plainEnd;
      continue;
    }

    const char = original[index]!;
    if (LINE_END_HYPHENS.has(char) && original[index + 1] === "\n") {
      const before = text.at(-1) ?? "";
      if (isSplitWord(before, codePointAt(original, index + 2))) {
        index += 2;
        continue;
      }
      if (char !== SOFT_HYPHEN) {
        emit(index, index + 1, "-");
        // After a space it's a dash rather than part of a word, so the break stays.
        index += before.trim() === "" ? 1 : 2;
        continue;
      }
    }
    // Soft hyphens are invisible anywhere else.
    if (char === SOFT_HYPHEN) {
      index++;
      continue;
    }

    const end = clusterEnd(original, index);
    const output = normalizeCluster(original.slice(index, end), options);
    if (output !== "") emit(index, end, output);
    index = end;
    if (original[index] === "\n" && CJK_AT_END.test(output)) index++;
  }

  return { text, toOriginal: (start, end) => offsets.toOriginal(start, end) };
}

/**
 * Whether a hyphen at a line end, between these characters, splits a word. Before a digit
 * ("COVID-⏎19"), or a capital after a small letter ("Anglo-⏎Saxon"), it's a real hyphen.
 */
function isSplitWord(before: string, after: string): boolean {
  const isNewCapital = LOWERCASE.test(before) && UPPERCASE.test(after);
  return LETTER.test(before) && LETTER.test(after) && !isNewCapital;
}

/** The end of the run of plain ASCII from `start`, which normalization copies as is. */
function plainRunEnd(original: string, start: number): number {
  let end = start;
  while (end < original.length && original.charCodeAt(end) < 0x80) {
    if (original[end] === "-" && original[end + 1] === "\n") return end;
    end++;
  }
  // An accent belongs to the letter before it, so that letter isn't plain.
  const isAccented = end > start && COMBINING_MARK.test(codePointAt(original, end));
  return isAccented ? end - 1 : end;
}

/** The end of the character at `start`, including the accents that follow it. */
function clusterEnd(original: string, start: number): number {
  let end = start + codePointAt(original, start).length;
  while (end < original.length && COMBINING_MARK.test(codePointAt(original, end))) {
    end += codePointAt(original, end).length;
  }
  return end;
}

/**
 * One character with its accents, normalized as a unit, so a letter and a combining
 * accent compare equal to the precomposed letter.
 */
function normalizeCluster(cluster: string, options: NormalizeOptions): string {
  const output = cluster.normalize("NFKC").replace(TYPOGRAPHIC, (char) => TYPED_PUNCTUATION[char]!);
  if (!options.ignoreDiacritics) return output;
  return output.normalize("NFD").replace(DIACRITICS, "").normalize("NFC");
}

/** A stretch of normalized text, and the range of the original it came from. */
interface Run {
  /** Where it starts in the normalized text. */
  readonly at: number;
  readonly start: number;
  end: number;
  /** Whether each character came from the one at the same place in the original range. */
  readonly isOneForOne: boolean;
}

/**
 * Maps normalized offsets to original ones. It stores runs rather than an offset per
 * character: most characters map one for one, and every searched page keeps its map.
 */
class OffsetMap {
  readonly #runs: Run[] = [];

  add(at: number, start: number, end: number, isOneForOne: boolean): void {
    const last = this.#runs.at(-1);
    if (isOneForOne && last?.isOneForOne && last.end === start) last.end = end;
    else this.#runs.push({ at, start, end, isOneForOne });
  }

  toOriginal(start: number, end: number): { start: number; end: number } {
    const first = this.#runAt(start);
    const last = this.#runAt(end - 1);
    return {
      start: first.isOneForOne ? first.start + start - first.at : first.start,
      // A match ending inside an expansion ("f" of "ﬁ") covers the whole original
      // character: the page can't highlight half a glyph.
      end: last.isOneForOne ? last.start + end - last.at : last.end,
    };
  }

  /** Binary search for the run that contains a normalized offset. */
  #runAt(offset: number): Run {
    let low = 0;
    let high = this.#runs.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >>> 1;
      if (this.#runs[middle]!.at <= offset) low = middle;
      else high = middle - 1;
    }
    return this.#runs[low]!;
  }
}

/** The query, normalized the same way as the page text. */
export function normalizeQuery(query: string, options: NormalizeOptions): string {
  return normalizeText(query, options).text;
}

function identity(text: string): NormalizedText {
  return { text, toOriginal: (start, end) => ({ start, end }) };
}

/** The whole code point at `index` (one or two UTF-16 units), or "" past the end. */
function codePointAt(text: string, index: number): string {
  const codePoint = text.codePointAt(index);
  return codePoint === undefined ? "" : String.fromCodePoint(codePoint);
}
