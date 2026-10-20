import { describe, expect, it } from 'vitest';
import type { PublishedData } from '~/cli/published_data';
import { publicCorpus, publishedCorpus } from '~/cli/published_data_double';
import { isPublic, publicReport } from './publicReport';

const CARRYING_PRIVATE_WORK_ADDED_LATER: [string, PublishedData][] = [
  ['user_details.privateRecordsAddedLater', { ...publicCorpus, user_details: { ...publicCorpus.user_details, privateRecordsAddedLater: [{}] } }], // biome-ignore format: one case a line
  ['issues.publicIssues.privateRecordsAddedLater', { ...publicCorpus, issues: { ...publicCorpus.issues, publicIssues: [{ ...publicCorpus.issues.publicIssues[0], privateRecordsAddedLater: [{}] }] } }], // biome-ignore format: one case a line
] as unknown as [string, PublishedData][];

describe('a public report', () => {
  it('is a run of public work alone, unchanged', () => {
    expect(isPublic(publicCorpus)).toBe(true);
    expect(publicReport(publicCorpus, 'a run')).toBe(publicCorpus);
  });

  it('is not a run carrying private work, which is refused naming every place it is carried', () => {
    expect(isPublic(publishedCorpus)).toBe(false);
    expect(() => publicReport(publishedCorpus, 'a run')).toThrow(
      /a run carries private work, in run_capabilities\.privateWork, .*issues\.privateIssues/,
    );
  });

  it.each(CARRYING_PRIVATE_WORK_ADDED_LATER)(
    'is not a run carrying private work in a field added later, %s, which is named',
    (where, run) => {
      expect(() => publicReport(run, 'a run')).toThrow(
        new Error(`The service holds public work only, and a run carries private work, in ${where}.`),
      );
    },
  );
});
