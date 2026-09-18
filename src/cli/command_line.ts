import { InvalidArgumentError } from 'commander';
import { isYear } from '~/shared/years';

export const parseYear = (raw: string, ciVariable?: string): number => {
  const trimmed = raw.trim();
  if (!trimmed) {
    return new Date().getFullYear();
  }
  if (!isYear(trimmed)) {
    const inCI = ciVariable ? ` In CI this is the ${ciVariable} variable.` : '';
    throw new InvalidArgumentError(`Give a four-digit year, for example ${new Date().getFullYear()}.${inCI}`);
  }
  return Number(trimmed);
};
