import { InvalidArgumentError } from 'commander';

/** `Date.UTC` maps 0-99 onto 1900-1999, so `25` and `0025` would silently report on 1925 rather than fail. */
export const parseYear = (raw: string, ciVariable?: string): number => {
  const trimmed = raw.trim();
  if (!trimmed) {
    return new Date().getFullYear();
  }
  if (!/^[1-9]\d{3}$/.test(trimmed)) {
    const inCI = ciVariable ? ` In CI this is the ${ciVariable} variable.` : '';
    throw new InvalidArgumentError(`Give a four-digit year, for example ${new Date().getFullYear()}.${inCI}`);
  }
  return Number(trimmed);
};
