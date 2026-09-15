/** The case fold is here, not at each reader: one that forgot would open a second bucket for the same files. */
export const extensionOf = (path: string): string => {
  const base = path.slice(path.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  // `extname` reads a bare `..` as a directory reference, not as a file with extension `.`
  if (dot <= 0 || base === '..') return '';
  return base.slice(dot).toLowerCase();
};
