import { isYear } from '~/shared/years';

/** Which report a path asks for, and which page of it. */
export interface Asked {
  /** Absent where what follows the subject is not a year, or is not a page of one. */
  readonly year?: string;
  /** The page's own path, which is empty for the story and for an address about neither. */
  readonly page: string;
}

/**
 * Read before a report is asked for, so a path is not rendered back at whoever sent it: a rest
 * parameter collects everything after the subject, and a year followed by one page of the site is
 * the whole of what an address here is. Anything else names no report, and is answered as a miss
 * rather than as the story of a year nobody asked for.
 */
export const askedFor = (rest: string | undefined, pages: readonly string[]): Asked => {
  // A path ending in the separator is read as the page it is of, and answered with a redirect to
  // the one address that page has rather than a second page at a second address.
  const [year, page = '', ...beyond] = (rest ?? '').replace(/\/$/, '').split('/');

  if (beyond.length > 0 || !isYear(year) || !pages.includes(page)) return { page: '' };
  return { year, page };
};
