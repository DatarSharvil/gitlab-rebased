import { describe, expect, it } from 'vitest';
import { publicCorpus, publishedCorpus } from '~/cli/published_data_double';
import { isPublic, publicReport } from './publicReport';

describe('a public report', () => {
  it('is a run of public work alone, unchanged', () => {
    expect(isPublic(publicCorpus)).toBe(true);
    expect(publicReport(publicCorpus, 'a run')).toBe(publicCorpus);
  });

  it('is not a run carrying private work, which is refused naming every place it is carried', () => {
    expect(isPublic(publishedCorpus)).toBe(false);
    expect(() => publicReport(publishedCorpus, 'a run')).toThrow(
      /a run carries private work, in run_capabilities\.privateWork, .*issues\.privateIssues.*network_graph\.issues/,
    );
  });
});
