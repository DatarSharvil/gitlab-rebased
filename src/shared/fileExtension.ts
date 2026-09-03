/**
 * `node:path`'s `extname`, minus the node import, so the ETL that buckets a diff by extension and
 * the charts that attribute lines to those buckets run the same function.
 */
export const extensionOf = (path: string): string => {
  const base = path.slice(path.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  // `extname` reads a bare `..` as a directory reference, not as a file with extension `.`
  if (dot <= 0 || base === '..') return '';
  return base.slice(dot);
};
