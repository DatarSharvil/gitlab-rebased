import { spanSeconds } from '~/shared/recordSpan';
import { sum } from './sums';

export const pick = <Record>(
  records: readonly Record[],
  measure: (record: Record) => number | null,
  fewest = false,
): { record: Record; value: number; ties: number } | undefined => {
  let picked: { record: Record; value: number; ties: number } | undefined;

  for (const record of records) {
    const value = measure(record);
    if (value === null) continue;
    if (!picked || (fewest ? value < picked.value : value > picked.value)) {
      picked = { record, value, ties: 1 };
    } else if (value === picked.value) {
      picked.ties += 1;
    }
  }

  return picked;
};

export const openFor = (mr: { createdAt: string; mergedAt?: string | null }) => spanSeconds(mr.createdAt, mr.mergedAt);

export const discussed = (mr: { private: true } | { private: false; commentCounts: { numberOfComments: number }[] }) =>
  mr.private ? null : sum(mr.commentCounts.map((count) => count.numberOfComments)) || null;

export const commentsOn = (item: { commentCount: number }) => item.commentCount || null;
