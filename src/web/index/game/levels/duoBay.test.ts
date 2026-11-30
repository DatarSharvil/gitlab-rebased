import { describe, expect, it } from 'vitest';
import { STORY_CONTEXT, storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { DUO_CASES, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { DUO_BAY_SOUNDS } from '../duoBaySound';
import { createPlay } from '../engine';
import { driven, playLevel } from '../playLevel';
import { stepPitch } from '../runnerSound';
import { duoBay } from './duoBay';
import { duoBayRoute } from './duoBayRoute';

const levelOf = (figures: StoryFigures) => duoBay(storyOf('duo-bay', figures), STORY_CONTEXT);

describe('Duo bay', () => {
  it.each([
    ['once', DUO_CASES.once, 1, 1],
    ['reviewed', DUO_CASES.reviewed, 12, 12],
    ['heavy', DUO_CASES.heavy, 28, 140],
  ] as const)(
    'prints every letter of a %s Duo year onto the tape on a scripted run, jumps for the Tape reel, then beams out',
    (_, figures, letters, counted) => {
      const level = levelOf(figures);
      const play = playLevel(level, duoBayRoute(), 30);

      expect({
        tape: level.tape.length,
        punched: level.punched,
        counted: level.counted,
        done: play.level.done,
        collected: play.level.geometry.collectible?.got,
        beamedOut: play.beamedOut,
      }).toEqual({ tape: letters, punched: letters, counted, done: true, collected: true, beamedOut: true });
      expect(toasts(play).sort()).toEqual(['Chorus read', 'Tape reel · 1 of 9']);
    },
  );

  it('sounds each printed letter on the scale step its five bits count to, five steps round', () => {
    const play = playLevel(levelOf(DUO_CASES.reviewed), duoBayRoute(), 30);
    const pitches = play.events.flatMap((event) =>
      event.kind === 'sound' && event.sound === DUO_BAY_SOUNDS.letter ? [event.pitch] : [],
    );

    expect(pitches).toEqual([0, 1, 0, 2, 1, 0, 1, 3, 4, 1].map(stepPitch));
  });

  it("spells Duo's line and the reader's handle along the tape, padded or cut to its letters", () => {
    expect(levelOf(DUO_CASES.reviewed).tape).toBe('REVIEWED BY ');
    expect(levelOf(DUO_CASES.heavy).tape).toBe('REVIEWED BY MACHINE CLEARED ');
    expect(
      duoBay(
        { ...storyOf('duo-bay', DUO_CASES.heavy), objects: { letters: { per: 1, count: 40 } } },
        {
          ...STORY_CONTEXT,
          reader: { ...STORY_CONTEXT.reader, username: 'o.brien-smith' },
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
    expect(play.level.done).toBe(false);
  });

  it('plays the bay with nothing on its tape for a reader Duo never reviewed for', () => {
    const level = duoBay(storyOf('duo-bay', FIXTURES.guardian.figures), STORY_CONTEXT);
    const play = playLevel(level, duoBayRoute(), 40);

    expect({ tape: level.tape, done: play.level.done, beamedOut: play.beamedOut }).toEqual({
      tape: '',
      done: true,
      beamedOut: true,
    });
  });
});
