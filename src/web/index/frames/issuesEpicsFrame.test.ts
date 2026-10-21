import { describe, expect, it } from 'vitest';
import { issuesEpicsFrameCopy } from './issuesEpicsFrame';

describe('the issues-epics frame copy', () => {
  it('names the issues under the figure, singular at one', () => {
    expect(issuesEpicsFrameCopy({ totalIssues: 1, totalEpics: 4, epics: true }).issues).toBe('issue');
    expect(issuesEpicsFrameCopy({ totalIssues: 0, totalEpics: 4, epics: true }).issues).toBe('issues');
    expect(issuesEpicsFrameCopy({ totalIssues: 17, totalEpics: 4, epics: true }).issues).toBe('issues');
  });

  it('adds the epics beside them, grouped and singular at one', () => {
    expect(issuesEpicsFrameCopy({ totalIssues: 17, totalEpics: 4, epics: true }).epics).toBe('and 4 epics');
    expect(issuesEpicsFrameCopy({ totalIssues: 1, totalEpics: 1, epics: true }).epics).toBe('and 1 epic');
    expect(issuesEpicsFrameCopy({ totalIssues: 17, totalEpics: 0, epics: true }).epics).toBe('and 0 epics');
    expect(issuesEpicsFrameCopy({ totalIssues: 0, totalEpics: 1_000_000, epics: true }).epics).toBe(
      'and 1,000,000 epics',
    );
  });

  it('says nothing about epics the report withheld, rather than counting them to zero', () => {
    expect(issuesEpicsFrameCopy({ totalIssues: 17, totalEpics: 0, epics: false }).epics).toBeNull();
  });

  it('labels the visualisation with the issues it illustrates', () => {
    expect(issuesEpicsFrameCopy({ totalIssues: 17, totalEpics: 4, epics: true }).visualisationLabel).toBe(
      'A grid lit in proportion to 17 issues',
    );
    expect(issuesEpicsFrameCopy({ totalIssues: 1, totalEpics: 1, epics: true }).visualisationLabel).toBe(
      'A grid lit in proportion to 1 issue',
    );
    expect(issuesEpicsFrameCopy({ totalIssues: 1_000_000, totalEpics: 0, epics: false }).visualisationLabel).toBe(
      'A grid lit in proportion to 1,000,000 issues',
    );
  });
});
