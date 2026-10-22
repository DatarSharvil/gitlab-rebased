import { spanSeconds } from '~/shared/recordSpan';
import { pluralize } from '../../../components/utils';
import { sum } from '../../../figures/sums';
import { type Highlight, highlightOf, pick, type Titled, type Untitled } from '../../highlights';
import { type TrendView, trendSeries } from '../../trendSeries';

type Counted = {
  projectId: string;
  mergedAt?: string | null;
  milestone?: string | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
};

type CountedAuthored = Counted & { createdAt: string; commitCount: number };

export type PublicAuthoredMergeRequest = CountedAuthored & Titled & { commentCounts: { numberOfComments: number }[] };
export type PrivateAuthoredMergeRequest = CountedAuthored & Untitled;
export type AuthoredMergeRequest = PublicAuthoredMergeRequest | PrivateAuthoredMergeRequest;

export type PublicReviewedMergeRequest = Counted & Titled;
export type PrivateReviewedMergeRequest = Counted & Untitled;
export type ReviewedMergeRequest = PublicReviewedMergeRequest | PrivateReviewedMergeRequest;

const linesChanged = (mr: Counted): number => mr.totalLinesAdded + mr.totalLinesDeleted;

export const mergeRequestTotals = (authored: AuthoredMergeRequest[], reviewed: ReviewedMergeRequest[]) => ({
  authored: authored.length,
  reviewed: reviewed.length,
  commits: sum(authored.map((mr) => mr.commitCount)),
  projects: new Set([...authored, ...reviewed].map((mr) => mr.projectId)).size,
  added: sum(authored.map((mr) => mr.totalLinesAdded)),
  deleted: sum(authored.map((mr) => mr.totalLinesDeleted)),
});

export const mergeRequestTrend = (
  authored: AuthoredMergeRequest[],
  reviewed: ReviewedMergeRequest[],
  view: TrendView,
  metric: 'count' | 'lines',
) =>
  trendSeries<'authored' | 'reviewed', Counted>(
    { authored, reviewed },
    {
      view,
      dateOf: (mr) => mr.mergedAt,
      milestoneOf: (mr) => (mr.mergedAt ? mr.milestone : null),
      weightOf: metric === 'lines' ? linesChanged : undefined,
    },
  );

export const formatDuration = (hours: number): string => {
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = Math.floor(hours / 24);
  const remainingHours = Math.round(hours % 24);
  return remainingHours === 0 ? `${days}d` : `${days}d ${remainingHours}h`;
};

const changed = (mr: Counted) => linesChanged(mr) || null;

const openFor = (mr: AuthoredMergeRequest) => spanSeconds(mr.createdAt, mr.mergedAt);

const discussed = (mr: AuthoredMergeRequest) =>
  mr.private ? null : sum(mr.commentCounts.map((count) => count.numberOfComments)) || null;

const linesFigure = (lines: number) => `${pluralize(lines, 'line')} changed`;

const mergedIn = (seconds: number) => `merged in ${formatDuration(seconds / 3600)}`;

export const mergeRequestHighlights = (
  authored: AuthoredMergeRequest[],
  reviewed: ReviewedMergeRequest[],
  diffStats: boolean,
): Highlight[] => {
  const biggest = diffStats ? pick(authored, changed) : undefined;
  const smallest = diffStats ? pick(authored, changed, true) : undefined;
  const quickest = pick(authored, openFor, true);
  const slowest = pick(authored, openFor);
  const mostDiscussed = pick(authored, discussed);
  const largestReview = diffStats ? pick(reviewed, changed) : undefined;

  return [
    biggest && highlightOf('Biggest', biggest.record, linesFigure(biggest.value)),
    smallest &&
      (smallest.ties > 1
        ? {
            label: 'Smallest',
            figure: `${smallest.ties} merge requests changed just ${pluralize(smallest.value, 'line')}`,
          }
        : highlightOf('Smallest', smallest.record, linesFigure(smallest.value))),
    quickest && highlightOf('Quickest', quickest.record, mergedIn(quickest.value)),
    slowest && highlightOf('Slowest', slowest.record, mergedIn(slowest.value)),
    mostDiscussed && highlightOf('Most discussed', mostDiscussed.record, pluralize(mostDiscussed.value, 'comment')),
    largestReview && highlightOf('Largest review', largestReview.record, linesFigure(largestReview.value)),
  ].filter((highlight) => highlight !== undefined);
};
