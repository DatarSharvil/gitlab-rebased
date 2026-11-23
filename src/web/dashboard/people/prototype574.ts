// PROTOTYPE for #574, throwaway: three person-card layouts, switched by ?variant=A|B|C. Never merge.
import { ref } from 'vue';
import { MONTH_ABBREVIATIONS } from '../../components/months';
import { type InteractionDimension, type InteractionSources, interactions } from './interactions';

export const VARIANTS = [
  { key: 'A', name: 'Line in the panel' },
  { key: 'B', name: 'Numbers on every tile' },
  { key: 'C', name: 'Person panel' },
] as const;

export type VariantKey = (typeof VARIANTS)[number]['key'];

const read = (): VariantKey => {
  const asked = new URLSearchParams(window.location.search).get('variant');
  return VARIANTS.find(({ key }) => key === asked)?.key ?? 'A';
};

export const variant = ref<VariantKey>(read());

export const go = (key: VariantKey) => {
  const url = new URL(window.location.href);
  url.searchParams.set('variant', key);
  window.history.replaceState(null, '', url);
  variant.value = key;
};

export interface Together {
  comments: number;
  reviewsReceived: number;
  reviewsGiven: number;
  conversations: number;
}

export const together = (
  sources: InteractionSources,
  filter: { dimension: InteractionDimension; path: string },
  reader: string,
  username: string,
): Together => {
  const of = (activity: 'comments' | 'reviews_received' | 'reviews_given') =>
    interactions(sources, activity, filter, reader).find((person) => person.username === username);
  const commented = of('comments');

  return {
    comments: commented?.count ?? 0,
    reviewsReceived: of('reviews_received')?.count ?? 0,
    reviewsGiven: of('reviews_given')?.count ?? 0,
    conversations: commented?.items.filter((item) => item.conversation).length ?? 0,
  };
};

export const conversationsIn = (items: { conversation: boolean }[]): number =>
  items.filter((item) => item.conversation).length;

export const lastMerged = (mergeRequests: { mergedAt?: string | null }[]): string | undefined => {
  const latest = mergeRequests
    .map(({ mergedAt }) => mergedAt)
    .filter((at): at is string => Boolean(at))
    .sort()
    .at(-1);
  if (latest === undefined) return undefined;
  const at = new Date(latest);
  return `${MONTH_ABBREVIATIONS[at.getUTCMonth()]} ${at.getUTCFullYear()}`;
};
