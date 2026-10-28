import { describe, expect, it } from 'vitest';
import { placed } from '../testing/stage';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES } from './frames/figureFixtures';
import { storyFrames } from './storyFrames';

const frames = storyFrames(FIXTURES.guardian.figures, {
  reader: FIXTURES.guardian.subject,
  gitlabYear: FIXTURE_YEAR,
});

const copyOf = (id: string, progress: number) => {
  const frame = frames.find((each) => each.id === id);
  if (frame?.kind !== 'copy') throw new Error(`no ${id} copy`);
  return frame.copy(progress);
};

describe('the Rebased story frames', () => {
  it('rhymes each content frame’s backdrop with its fact, and gives the cover and the card none', () => {
    expect(Object.fromEntries(frames.map(({ id, stage }) => [id, stage.backdrop]))).toEqual({
      cover: undefined,
      'blank-page': 'stars',
      multiply: 'forest',
      reach: 'stars',
      rhythm: 'stars',
      lifted: 'void',
      together: 'stars',
      'personal-bests': 'void',
      'your-mark': 'cells',
      finale: 'stars',
      'your-card': undefined,
    });
  });

  it('rolls the multiply copy’s count up to every merged merge request with the frame’s progress', () => {
    const rolled = (progress: number) => copyOf('multiply', progress).body[0];
    expect(rolled(0)).not.toEqual(rolled(1));
    expect(rolled(1)).toEqual(['Into ', { figure: 34, key: true }, '.']);
  });

  it('names your archetype and your cells in the your mark copy', () => {
    expect(copyOf('your-mark', 1).caption).toEqual([
      ['archetype', 'guardian'],
      ['cells', 34],
    ]);
  });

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
    reader: FIXTURES.guardian.subject,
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
    if (!previous || !finale) throw new Error('the story has no finale');
    expect(placed(finale.stage).map(({ x, y }) => [x, y])).toEqual(placed(previous.stage).map(({ x, y }) => [x, y]));
    expect(placed(finale.stage).every(({ alpha }) => alpha === 0)).toBe(true);
  });

  it('ends on your card, which scrolls in whole and clears the stage for itself', () => {
    const card = frames.at(-1);
    expect(card).toMatchObject({ id: 'your-card', label: 'Your card', flows: true });
    expect(card?.stage.scene).toBe('cleared');
  });

  it('gives every frame the same cells, one per merged merge request', () => {
    const cells = new Set(frames.flatMap((frame) => (frame.stage ? [frame.stage.cells] : [])));
    expect([...cells]).toEqual([{ count: FIXTURES.guardian.figures.totalMergedMRs, perCell: 1 }]);
  });
});
