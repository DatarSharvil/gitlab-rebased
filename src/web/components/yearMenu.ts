import { HOME_PAGE } from '../index/invitation';
import type { DisclosureItem } from './rebased/disclosureDropdown';

export interface YearAt {
  readonly year: string;
  readonly at: string;
}

export const yearItems = (years: readonly YearAt[], current?: string): DisclosureItem[] =>
  years.map(({ year, at }) => ({ text: year, href: at, current: year === current }));

const GATHER_ANOTHER: DisclosureItem = { text: 'Gather another year…', href: HOME_PAGE, current: false };

export const yearMenuOf = (
  years: readonly YearAt[],
  current: string,
  { gatherAnother }: { gatherAnother: boolean },
): DisclosureItem[] | undefined => {
  if (gatherAnother) return [...yearItems(years, current), GATHER_ANOTHER];
  return years.length > 1 ? yearItems(years, current) : undefined;
};
