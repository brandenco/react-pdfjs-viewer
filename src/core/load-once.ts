/**
 * Runs `load` on the first call and shares its result with later ones. A failure isn't
 * kept, so the next call tries again: a chunk that failed to download once (offline for a
 * moment, say) doesn't break the viewer until the page is reloaded.
 */
export function loadOnce<T>(load: () => Promise<T>): () => Promise<T> {
  let result: Promise<T> | null = null;
  return () => {
    result ??= load().catch((error: unknown) => {
      result = null;
      throw error;
    });
    return result;
  };
}
