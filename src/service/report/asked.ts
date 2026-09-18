import { isYear } from '~/shared/years';

/** Which report a path asks for, and which page of it. */
export interface Asked {
  /** Absent where what follows the subject is not a year, or is not a page of one. */
  readonly year?: string;
  /** The page's own path, which is empty for the story and for an address about neither. */
  readonly page: string;
}

export const askedFor = (rest: string | undefined, pages: readonly string[]): Asked => {
  const [year, page = '', ...beyond] = (rest ?? '').replace(/\/$/, '').split('/');

  if (beyond.length > 0 || !isYear(year) || !pages.includes(page)) return { page: '' };
  return { year, page };
};
