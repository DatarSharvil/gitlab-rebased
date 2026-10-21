import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileScript, parse } from 'vue/compiler-sfc';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { FIGURES, FIXTURE_YEAR, withheld } from './frames/figureFixtures';
import { SUBJECTS } from './frames/subjectFixtures';
import { storyFrames } from './storyFrames';

const frames = storyFrames(FIGURES.typical, {
  userInfo: SUBJECTS.typical,
  capabilities: EVERY_CAPABILITY,
  gitlabYear: FIXTURE_YEAR,
  base: '/',
});

const declaredProps = (component: string): string[] => {
  const file = `src/web/index/frames/${component}.vue`;
  const { descriptor } = parse(readFileSync(file, 'utf8'), { filename: file });
  const { bindings = {} } = compileScript(descriptor, { id: component });
  return Object.entries(bindings)
    .filter(([, binding]) => binding === 'props')
    .map(([name]) => name);
};

const SCROLL_STORY_PASSES = ['progress', 'flip'];

describe('the Rebased story frames', () => {
  it('opens on the cover, tells the slides’ content in their order, and closes, so the cutover moves no figure', () => {
    expect(frames.map((frame) => frame.id)).toEqual([
      'cover',
      'total-mrs',
      'lines-of-code',
      'active-days',
      'busiest-month',
      'collaborators',
      'top-project',
      'languages',
      'code-reviews',
      'issues-epics',
      'cycle-time',
      'personality',
      'closing',
    ]);
  });

  it.each(frames.map((frame) => [frame.id, frame] as const))(
    'hands the %s frame exactly the props it declares, so the list and the frames cannot drift',
    (_, frame) => {
      const declared = declaredProps(frame.component).filter((name) => !SCROLL_STORY_PASSES.includes(name));

      expect(Object.keys(frame.props).sort()).toEqual(declared.sort());
    },
  );

  it('hands each content frame its figures from the one computation', () => {
    const byId = Object.fromEntries(frames.map((frame) => [frame.id, frame.props]));

    expect(byId['total-mrs']).toMatchObject({ totalAuthoredMRs: 39, totalReviewedMRs: 103, uniqueProjects: 9 });
    expect(byId['cycle-time']).toMatchObject({ averageMRCycleTime: 31, totalMergedMRs: 34 });
    expect(byId['issues-epics']).toMatchObject({ totalIssues: 17, totalEpics: 4, capabilities: EVERY_CAPABILITY });
    expect(byId.personality).toMatchObject({ totalLinesAdded: 2289, capabilities: EVERY_CAPABILITY });
  });

  it('lights the shared blocks for every content frame’s figure, and none on the cover or the closing frame', () => {
    expect(frames.map((frame) => [frame.id, frame.blocks?.value])).toEqual([
      ['cover', undefined],
      ['total-mrs', 39],
      ['lines-of-code', 2289],
      ['active-days', 187],
      ['busiest-month', 8],
      ['collaborators', 22],
      ['top-project', 21],
      ['languages', 412],
      ['code-reviews', 103],
      ['issues-epics', 17],
      ['cycle-time', 31],
      ['personality', 142],
      ['closing', undefined],
    ]);
    expect(frames[1]?.blocks?.label).toBe('A grid lit in proportion to 39 merge requests shipped');
  });

  it('leaves the blocks unlit for the frames whose figures a withheld capability hides', () => {
    const withheldFrames = storyFrames(FIGURES.typical, {
      userInfo: SUBJECTS.typical,
      capabilities: withheld('diffStats'),
      gitlabYear: FIXTURE_YEAR,
      base: '/',
    });
    const unlit = withheldFrames.filter((frame) => frame.blocks?.value === 0).map((frame) => frame.id);
    expect(unlit).toEqual(['lines-of-code', 'languages', 'personality']);
  });

  it('gives every frame a distinct sentence-case label for its rail dot', () => {
    const labels = frames.map((frame) => frame.label);

    expect(new Set(labels).size).toBe(labels.length);
    for (const label of labels) expect(label).toMatch(/^[A-Z][a-z ]+$/);
  });
});
