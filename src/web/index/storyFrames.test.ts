import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileScript, parse } from 'vue/compiler-sfc';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { placed } from '../testing/stage';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES } from './frames/figureFixtures';
import { storyFrames } from './storyFrames';

const frames = storyFrames(FIXTURES.guardian.figures, {
  userInfo: FIXTURES.guardian.subject,
  capabilities: EVERY_CAPABILITY,
  gitlabYear: FIXTURE_YEAR,
});

const declaredProps = (component: string): string[] => {
  const file = `src/web/index/frames/${component}.vue`;
  const { descriptor } = parse(readFileSync(file, 'utf8'), { filename: file });
  const { bindings = {} } = compileScript(descriptor, { id: component });
  return Object.entries(bindings)
    .filter(([, binding]) => binding === 'props')
    .map(([name]) => name);
};

const SCROLL_STORY_PASSES = ['progress'];

describe('the Rebased story frames', () => {
  it.each(frames.map((frame) => [frame.id, frame] as const))(
    'hands the %s frame exactly the props it declares, so the list and the frames cannot drift',
    (_, frame) => {
      const declared = declaredProps(frame.component).filter((name) => !SCROLL_STORY_PASSES.includes(name));

      expect(Object.keys(frame.props).sort()).toEqual(declared.sort());
    },
  );

  it('opens on the cover, sets the stage for each content frame in the story’s order, and closes', () => {
    expect(frames.map(({ id }) => id)).toEqual([
      'cover',
      'blank-page',
      'multiply',
      'reach',
      'rhythm',
      'lifted',
      'together',
      'personal-bests',
      'your-mark',
      'finale',
      'your-card',
    ]);
  });

  const NOTHING_MERGED = 'No merge requests merged this year, so the stage holds only the lead block';
  const nothingMerged = storyFrames(EDGE_CASES.nothingMerged, {
    userInfo: FIXTURES.guardian.subject,
    capabilities: EVERY_CAPABILITY,
    gitlabYear: FIXTURE_YEAR,
  });

  it.each([
    ['multiply', NOTHING_MERGED],
    ['reach', NOTHING_MERGED],
    ['rhythm', NOTHING_MERGED],
    ['your-mark', NOTHING_MERGED],
  ])('holds only the lead block in the %s frame, and says so, for a year with no merged work', (id, label) => {
    const stage = nothingMerged.find((frame) => frame.id === id)?.stage;
    if (!stage) throw new Error(`no ${id} stage`);
    expect(placed(stage)).toEqual([]);
    expect(stage.key).toBeUndefined();
    expect(stage.label).toBe(label);
  });

  it('follows your mark with the finale, fading the cells the frame before it left and flying the lead block home', () => {
    const [previous, finale] = frames.slice(-3, -1);
    expect(finale?.label).toBe('Finale');
    if (!previous?.stage || !finale?.stage) throw new Error('the story has no finale');
    expect(placed(finale.stage).map(({ x, y }) => [x, y])).toEqual(placed(previous.stage).map(({ x, y }) => [x, y]));
    expect(placed(finale.stage).every(({ alpha }) => alpha === 0)).toBe(true);
  });

  it('ends on your card, which scrolls in whole and clears the stage for itself', () => {
    const card = frames.at(-1);
    expect(card).toMatchObject({ id: 'your-card', label: 'Your card', flows: true });
    expect(card?.stage?.scene).toBe('cleared');
  });

  it('gives every frame the same cells, one per merged merge request', () => {
    const cells = new Set(frames.flatMap((frame) => (frame.stage ? [frame.stage.cells] : [])));
    expect([...cells]).toEqual([{ count: FIXTURES.guardian.figures.totalMergedMRs, perCell: 1 }]);
  });
});
