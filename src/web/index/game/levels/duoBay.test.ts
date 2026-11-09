import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../../testing/recordingCanvas';
import { DUO_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { type StoryLevel, storyLevels } from '../../storyLevels';
import { drawPlay, surfaceFor } from '../draw';
import { createPlay, type Play } from '../engine';
import { atMoment, driven, playLevel } from '../playLevel';
import { duoBay } from './duoBay';
import { duoBayRoute } from './duoBayRoute';

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const storyOf = (figures: StoryFigures): StoryLevel | undefined =>
  storyLevels(figures, CONTEXT).find(({ id }) => id === 'duo-bay');

const levelOf = (figures: StoryFigures) => {
  const story = storyOf(figures);
  if (!story) throw new Error('no Duo bay');
  return duoBay(story, CONTEXT);
};

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

describe('Duo bay', () => {
  it.each([
    ['once', DUO_CASES.once, 1, 1],
    ['reviewed', DUO_CASES.reviewed, 12, 12],
    ['heavy', DUO_CASES.heavy, 28, 140],
  ] as const)(
    'prints every letter of a %s Duo year onto the tape on a scripted run, then beams out',
    (_, figures, letters, counted) => {
      const level = levelOf(figures);
      const play = playLevel(level, duoBayRoute(), 30);

      expect({
        tape: level.tape.length,
        punched: level.punched,
        counted: level.counted,
        done: level.done,
        collectible: level.geometry.collectible,
        beamedOut: play.beamedOut,
      }).toEqual({ tape: letters, punched: letters, counted, done: true, collectible: null, beamedOut: true });
      expect(toasts(play)).toEqual(['Chorus read']);
    },
  );

  it.each(Object.entries(DUO_CASES))(
    'opens the %s payoff with the tape full and the runner still in the bay',
    (_, figures) => {
      const play = atMoment(levelOf(figures), 'payoff', duoBayRoute(), { still: true });

      expect({ done: play.level.done, hidden: play.runner.hidden }).toEqual({ done: true, hidden: false });
    },
  );

  it("spells Duo's line and the reader's handle along the tape, padded or cut to its letters", () => {
    expect(levelOf(DUO_CASES.reviewed).tape).toBe('REVIEWED BY ');
    expect(levelOf(DUO_CASES.heavy).tape).toBe('REVIEWED BY MACHINE CLEARED ');
    expect(
      duoBay(
        { ...(storyOf(DUO_CASES.heavy) as StoryLevel), objects: { letters: { per: 1, count: 40 } } },
        {
          ...CONTEXT,
          reader: { ...CONTEXT.reader, username: 'o.brien-smith' },
        },
      ).tape,
    ).toBe('REVIEWED BY MACHINE CLEARED BY O BRIEN S');
  });

  it('prints letters as the runner walks the tape, counting the changes the printed letters stand for', () => {
    const level = levelOf(DUO_CASES.heavy);
    const play = createPlay(level);
    driven(
      play,
      () => ({ right: true }),
      20,
      (now) => now.runner.x > now.level.geometry.LW * 0.5,
    );

    expect(level.punched).toBeGreaterThan(10);
    expect(level.punched).toBeLessThan(20);
    expect(level.counted).toBe(level.punched * 5);
    expect(level.done).toBe(false);
  });

  it('is never built for a reader Duo never reviewed for', () => {
    expect(storyOf(FIXTURES.guardian.figures)).toBeUndefined();
  });

  it('lays the bay out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) => createPlay(levelOf(DUO_CASES.reviewed), { view: { W, H: 300 } }).level.geometry;

    expect(placed(900)).toEqual(placed(480));
    expect(placed(480).LW).toBe(840);
  });

  it('draws every moment of a heavy Duo run, from the empty tape to the beam out', () => {
    const canvasOf = (width: number, height: number) => recordingCanvas(width, height).canvas;
    const surface = surfaceFor(canvasOf(480, 300), canvasOf, 480, 300);
    const route = duoBayRoute();
    const play = driven(
      createPlay(levelOf(DUO_CASES.heavy)),
      (now) => {
        drawPlay(surface, now);
        return route(now);
      },
      30,
    );

    expect(play.beamedOut).toBe(true);
  });
});
