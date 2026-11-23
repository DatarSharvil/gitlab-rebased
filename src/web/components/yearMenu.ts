import type { DisclosureItem } from './rebased/disclosureDropdown';

export interface YearAt {
  readonly year: string;
  readonly at: string;
}

export const yearItems = (years: readonly YearAt[], current?: string): DisclosureItem[] =>
  years.map(({ year, at }) => ({ text: year, href: at, current: year === current }));

export const yearMenuOf = (years: readonly YearAt[], current: string): DisclosureItem[] | undefined =>
  years.length > 1 ? yearItems(years, current) : undefined;
