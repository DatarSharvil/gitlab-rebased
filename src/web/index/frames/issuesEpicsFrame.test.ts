import { describe, expect, it } from 'vitest';
import { issuesEpicsBlocks, issuesEpicsFrameCopy } from './issuesEpicsFrame';

describe('the issues-epics frame copy', () => {
  it('names the issues under the figure, and counts the epics beside them', () => {
    expect(issuesEpicsFrameCopy({ totalIssues: 17, totalEpics: 4, epics: true })).toEqual({
      issues: 'issues',
      epics: 'and 4 epics',
    });
  });

  it('counts no epics as 0 when the report has them', () => {
    expect(issuesEpicsFrameCopy({ totalIssues: 17, totalEpics: 0, epics: true }).epics).toBe('and 0 epics');
  });

  it('says nothing about epics the report withheld, rather than counting them to zero', () => {
    expect(issuesEpicsFrameCopy({ totalIssues: 17, totalEpics: 0, epics: false }).epics).toBeNull();
  });

  it('lights the blocks for the issues, labelled by them', () => {
    expect(issuesEpicsBlocks({ totalIssues: 17 })).toEqual({
      value: 17,
      label: 'A grid lit in proportion to 17 issues',
    });
  });
});
