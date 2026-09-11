/**
 * `node:path`'s `extname` in lower case, minus the node import, so the ETL that buckets a diff by
 * extension and the charts that attribute lines to those buckets run the same function.
 *
 * The fold belongs here rather than at each reader: case is not a distinction a bucket carries —
 * `.TS` and `.ts` are one language — and a reader that forgot to fold would silently open a second
 * bucket for the same files.
 */
export const extensionOf = (path: string): string => {
  const base = path.slice(path.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  // `extname` reads a bare `..` as a directory reference, not as a file with extension `.`
  if (dot <= 0 || base === '..') return '';
  return base.slice(dot).toLowerCase();
};
