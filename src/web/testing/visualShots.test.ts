import { describe, expect, it } from 'vitest';
import { type StorybookIndex, visualShots } from './visualShots';

const indexOf = (...stories: [id: string, title: string, tags?: string[]][]): StorybookIndex => ({
  entries: Object.fromEntries(stories.map(([id, title, tags = []]) => [id, { type: 'story', id, title, tags }])),
});

describe('visualShots', () => {
  it('shoots nothing else Storybook holds, nor any docs page', () => {
    const { entries } = indexOf(
      ['levels-boot--guardian', 'Levels/Boot'],
      ['build-log-full-journey--sign-in-to-the-dashboard', 'Build Log/Full journey'],
      ['components-rebasedbutton--default', 'Components/RebasedButton'],
      ['service-index-signincard--signed-out', 'Service/index/SignInCard'],
    );
    const docs = { type: 'docs', id: 'levels-boot--docs', title: 'Levels/Boot' };

    expect(visualShots({ entries: { ...entries, [docs.id]: docs } })).toEqual(['levels-boot--guardian']);
  });

  it("shoots every level's stories but the playable ones, which never hold still", () => {
    const index = indexOf(
      ['levels-boot--guardian', 'Levels/Boot'],
      ['levels-boot--arrival', 'Levels/Boot'],
      ['levels-boot--playable', 'Levels/Boot', ['live']],
    );

    expect(visualShots(index)).toEqual(['levels-boot--arrival', 'levels-boot--guardian']);
  });

  it('shoots the gate field every service page stands on, and none of the forms on it', () => {
    const index = indexOf(
      ['service-surface-storysurface--queued', 'Service/surface/StorySurface'],
      ['service-surface-gatherloader--queued', 'Service/surface/GatherLoader'],
      ['service-index-signincard--signed-out', 'Service/index/SignInCard'],
    );

    expect(visualShots(index)).toEqual(['service-surface-storysurface--queued']);
  });

  it('shoots every dashboard story: dark, light and a private year', () => {
    const index = indexOf(
      ['dashboard--in-dark-mode', 'Dashboard'],
      ['dashboard--in-light-mode', 'Dashboard'],
      ['dashboard--private-year', 'Dashboard'],
    );

    expect(visualShots(index)).toEqual([
      'dashboard--in-dark-mode',
      'dashboard--in-light-mode',
      'dashboard--private-year',
    ]);
  });

  it('shoots the home page and each standalone service page in one state, and none of their other states', () => {
    const index = indexOf(
      ['service-index-signincard--signed-in-years-held', 'Service/index/SignInCard'],
      ['service-index-signincard--run-queued', 'Service/index/SignInCard'],
      ['service-authorised-authorisingviewer--default', 'Service/authorised/AuthorisingViewer'],
      ['service-bugrun-playbugrun--signed-out', 'Service/bugRun/PlayBugRun'],
      ['service-bugrun-leaderboardpage--many-pages', 'Service/bugRun/LeaderboardPage'],
      ['service-bugrun-leaderboardpage--loading', 'Service/bugRun/LeaderboardPage'],
      ['service-report-noreportmessage--default', 'Service/report/NoReportMessage'],
      ['service-operator-operatorforms--default', 'Service/operator/OperatorForms'],
      ['service-operator-unlockform--default', 'Service/operator/UnlockForm'],
      ['service-operator-unlockform--refused', 'Service/operator/UnlockForm'],
    );

    expect(visualShots(index)).toEqual([
      'service-authorised-authorisingviewer--default',
      'service-bugrun-leaderboardpage--many-pages',
      'service-bugrun-playbugrun--signed-out',
      'service-index-signincard--signed-in-years-held',
      'service-operator-operatorforms--default',
      'service-operator-unlockform--default',
      'service-report-noreportmessage--default',
    ]);
  });

  it('shoots a story only one build has once, so one renamed or dropped is a difference rather than skipped', () => {
    const before = indexOf(['levels-boot--arrival', 'Levels/Boot'], ['levels-boot--guardian', 'Levels/Boot']);
    const after = indexOf(['levels-boot--guardian', 'Levels/Boot'], ['levels-boot--minimum', 'Levels/Boot']);

    expect(visualShots(before, after)).toEqual([
      'levels-boot--arrival',
      'levels-boot--guardian',
      'levels-boot--minimum',
    ]);
  });
});
