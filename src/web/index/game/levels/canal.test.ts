import { describe, expect, it } from 'vitest';
import { drawnRun } from '../../../testing/drawnRun';
import { FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import { counterLine } from '../../levelCopy';
import { spoken } from '../../phrases';
import type { StoryFigures } from '../../storyFigures';
import { storyLevels } from '../../storyLevels';
import { createPlay, type Play } from '../engine';
import { captionOf } from '../levelText';
import { atMoment, driven, playLevel } from '../playLevel';
import { boardwalkRoute } from './boardwalkRoute';
import { canal } from './canal';

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const storyOf = (figures: StoryFigures) => {
  const story = storyLevels(figures, CONTEXT).find(({ id }) => id === 'canal');
  if (!story) throw new Error('The canal is not in the run');
  return story;
};

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

const SHOWN = Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures] as const);

describe('The canal', () => {
  it.each(SHOWN)('fills the channel on a %s year, takes the Main drop and beams out from the pad', (_, figures) => {
    const story = storyOf(figures);
    const level = canal(story);
    const play = playLevel(level, boardwalkRoute(), 60);

    expect({
      counter: spoken(counterLine(story.copy.counter, level.counted)),
      collected: level.geometry.collectible?.got,
      done: level.done,
      beamedOut: play.beamedOut,
    }).toEqual({ counter: '12 of 12 months flowing', collected: true, done: true, beamedOut: true });
    expect(toasts(play)).toEqual(expect.arrayContaining(['Merged to main', 'Main drop · 1 of 8']));
  });

  it.each(SHOWN)('opens the %s payoff merged to main, the runner on the walk', (_, figures) => {
    const play = atMoment(canal(storyOf(figures)), 'payoff', boardwalkRoute(), { still: true });

    expect({ done: play.level.done, hidden: play.runner.hidden }).toEqual({ done: true, hidden: false });
  });

  it('fills month by month as the runner walks it, the caption counting the months flowing', () => {
    const story = storyOf(FIXTURES.guardian.figures);
    const level = canal(story);
    const play = createPlay(level);
    driven(play, boardwalkRoute(), 60, () => level.counted >= 6);

    expect({ counted: level.counted, done: level.done }).toEqual({ counted: 6, done: false });
    expect(spoken(captionOf(story, level.done, level.counted).counter)).toBe('6 of 12 months flowing');
  });

  it('waits on its headline until merged, then says it all runs to main with no branch count', () => {
    const story = storyOf(FIXTURES.guardian.figures);
    const play = playLevel(canal(story), boardwalkRoute(), 60);
    const caption = captionOf(story, play.level.done, play.level.counted);

    expect(captionOf(story, false, 0).headline).toEqual([]);
    expect(spoken(caption.counter)).toBe('34 changes · one head');
    expect(spoken(caption.counter)).not.toMatch(/branch/);
  });

  it('runs deepest under the peak month', () => {
    const figures = { ...FIXTURES.guardian.figures, monthlyMerges: [1, 1, 1, 1, 1, 1, 1, 9, 1, 1, 1, 1] };
    const level = canal(storyOf(figures));
    level.layout(300);
    const middleOf = (month: number) => level.c0 + ((level.c1 - level.c0) * (month + 0.5)) / 12;
    const surfaces = Array.from({ length: 12 }, (_, month) => level.surface(middleOf(month)));

    expect(surfaces.indexOf(Math.min(...surfaces))).toBe(7);
  });

  it('puts a runner who walks into a break back on the walk before it', () => {
    const level = canal(storyOf(FIXTURES.guardian.figures));
    let fell = false;
    const play = playLevel(
      level,
      (now) => {
        fell ||= now.level.fall > 0;
        return fell ? {} : { right: true };
      },
      12,
    );

    expect(toasts(play)).toContain('Into the water');
    expect({ y: play.runner.y, air: play.runner.air }).toEqual({ y: level.geometry.PY, air: 0 });
  });

  it('lays the canal out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) => createPlay(canal(storyOf(FIXTURES.guardian.figures)), { view: { W, H: 300 } }).level;

    expect(placed(900).geometry).toEqual(placed(480).geometry);
    expect(placed(480).geometry.LW).toBe(1248);
  });

  it('draws every moment of the walk to main, built once', () => {
    const { play, builds } = drawnRun(canal(storyOf(FIXTURES.guardian.figures)), boardwalkRoute(), 60);

    expect({ beamedOut: play.beamedOut, builds }).toEqual({ beamedOut: true, builds: 1 });
  });
});
