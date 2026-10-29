import type { Capability, RunCapabilities } from '~/shared/capabilities';
import { withinTheYear } from '~/shared/years';
import type { StoryFigures, StorySources } from './storyFigures';

const WITHHELD_WITHOUT = {
  diffStats: ['totalLinesAdded', 'totalLinesDeleted'],
  activityEvents: ['movedSomeoneForward'],
} as const satisfies Partial<Record<Capability, readonly (keyof StoryFigures)[]>>;

type Withholding = keyof typeof WITHHELD_WITHOUT;

export type WithheldFigure = (typeof WITHHELD_WITHOUT)[Withholding][number];

export type StoryCapabilities = Pick<RunCapabilities, Withholding>;

export interface StoryYear {
  sources: StorySources;
  year: number;
  asOf: Date;
  merged: StorySources['authoredMergeRequests'];
  withheld: ReadonlySet<WithheldFigure>;
}

export const storyYear = (
  sources: StorySources,
  year: string | number,
  capabilities: StoryCapabilities,
  asOf = new Date(),
): StoryYear => {
  const reported = Number(year);
  const mergedWithin = ({ mergedAt }: { mergedAt?: string | null }) => !!mergedAt && withinTheYear(mergedAt, reported);
  const { publicMergeRequests, privateMergeRequests } = sources.authoredMergeRequests;
  const withheld = (Object.keys(WITHHELD_WITHOUT) as Withholding[]).flatMap((capability) =>
    capabilities[capability] ? [] : WITHHELD_WITHOUT[capability],
  );

  return {
    sources,
    year: reported,
    asOf,
    merged: {
      publicMergeRequests: publicMergeRequests.filter(mergedWithin),
      privateMergeRequests: privateMergeRequests.filter(mergedWithin),
    },

    withheld: new Set(withheld),
  };
};
