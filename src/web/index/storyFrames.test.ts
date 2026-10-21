import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileScript, parse } from 'vue/compiler-sfc';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { FIGURES, FIXTURE_YEAR } from './frames/figureFixtures';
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

  it('gives every frame a distinct sentence-case label for its rail dot', () => {
    const labels = frames.map((frame) => frame.label);

    expect(new Set(labels).size).toBe(labels.length);
    for (const label of labels) expect(label).toMatch(/^[A-Z][a-z ]+$/);
  });
});
