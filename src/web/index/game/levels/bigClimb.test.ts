import { describe, expect, it } from 'vitest';
import { STORY_CONTEXT, storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { archetype } from '../../archetype';
import { COLLABORATION_CASES, DUO_CASES, EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { storyLevels } from '../../storyLevels';
import { createPlay, type Play } from '../engine';
import { atMoment, driven, playLevel } from '../playLevel';
import { viewOf } from '../view';
import { type BigClimbLevel, bigClimb } from './bigClimb';
import { bigClimbRoute, liftRoute } from './bigClimbRoute';

const levelOf = (figures: StoryFigures) => bigClimb(storyOf('big-climb', figures));

const onSummit = (play: Play) => {
  const { summit, lift } = play.level as BigClimbLevel;
  return !play.runner.air && play.runner.y === summit.y && play.runner.x < lift.x - 8;
};

const stand = () => ({});
const walkLeft = () => ({ left: true });

const onFloor = (play: Play) => !play.runner.air && play.runner.y === play.level.geometry.PY;

const SHOWN = [
  ...Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures] as const),
  ['heavy Duo', DUO_CASES.heavy] as const,
];

describe('The big climb', () => {
  it('rides the service lift past every month to the summit, lifting March as the peak', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = playLevel(level, liftRoute(), 40);

    expect({ done: play.level.done, counted: level.counted, beamedOut: play.beamedOut }).toEqual({
      done: true,
      counted: 12,
      beamedOut: true,
    });
    expect(toasts(play)).toEqual(
      expect.arrayContaining([
        'Service lift · rising',
        'Jan · 2 changes',
        'Jul · 1 change',
        'Mar · your peak',
        'Summit',
      ]),
    );
  });

  it('names a month with nothing in it by the month alone, never a zero', () => {
    const play = playLevel(levelOf(FIXTURES.minimum.figures), liftRoute(), 40);

    expect(toasts(play)).toEqual(expect.arrayContaining(['Jan', 'Oct · your peak']));
    expect(toasts(play).filter((said) => /\b0\b/.test(said))).toEqual([]);
  });

  it.each(SHOWN)('climbs every stone of the %s year, takes the Summit flag and lifts the peak month', (_, figures) => {
    const level = levelOf(figures);
    const play = playLevel(level, bigClimbRoute(), 60);

    expect({
      collected: play.level.geometry.collectible?.got,
      lifted: level.peak.lift,
      done: play.level.done,
      counted: level.counted,
      beamedOut: play.beamedOut,
      lift: level.lift.state,
    }).toEqual({ collected: true, lifted: 1, done: true, counted: 12, beamedOut: true, lift: 'idle' });
    expect(toasts(play)).toContain('Summit flag · 1 of 8');
  });

  it('brings the service lift back down for a second ride, without repeating its toasts', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = createPlay(level);
    const { lift } = level;
    driven(play, liftRoute(), 30, onSummit);
    driven(play, walkLeft, 10, onFloor);
    driven(play, stand, 15, () => lift.state === 'idle');
    expect(lift.cur).toBe(play.level.geometry.PY);
    driven(play, liftRoute(), 40);

    expect({ rides: lift.rides, done: play.level.done, beamedOut: play.beamedOut }).toEqual({
      rides: 2,
      done: true,
      beamedOut: true,
    });
    expect(toasts(play).filter((text) => /Service lift|Summit$|your peak/.test(text))).toEqual([
      'Service lift · rising',
      'Mar · your peak',
      'Summit',
    ]);
  });

  it('names a month stone again when the runner leaves it and comes back, after a lift ride too', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = createPlay(level);
    const [jan] = level.stones;
    if (!jan) throw new Error('no January stone');
    const standOn = (x: number, y: number) => {
      Object.assign(play.runner, { x, y, vx: 0, vy: 0, air: 0 });
      driven(play, stand, 0.5);
    };
    driven(play, liftRoute(), 30, onSummit);
    driven(play, walkLeft, 10, onFloor);
    for (let visit = 0; visit < 2; visit++) {
      standOn(jan.x + jan.w / 2, jan.y);
      standOn(jan.x + jan.w / 2 + 200, play.level.geometry.PY);
    }

    expect(toasts(play).filter((text) => text.startsWith('Jan ·'))).toEqual(['Jan · 2 changes', 'Jan · 2 changes']);
  });

  it('rides the lift back to the summit after climbing from the floor to the Summit flag below a raised November peak', () => {
    const story = storyOf('big-climb', FIXTURES.engine.figures);
    const months = [14, 16, 19, 21, 22, 18, 20, 24, 27, 20, 34, 16];
    const level = bigClimb({ ...story, months });
    const play = createPlay(level);
    driven(play, liftRoute(), 30, onSummit);
    driven(play, walkLeft, 10, onFloor);
    driven(play, bigClimbRoute(), 60, () => !!play.level.geometry.collectible?.got);
    driven(play, walkLeft, 10, onFloor);
    driven(play, liftRoute(), 40);

    expect({
      peak: level.peak.i,
      lifted: level.peak.lift,
      collected: play.level.geometry.collectible?.got,
      done: play.level.done,
      beamedOut: play.beamedOut,
    }).toEqual({ peak: 10, lifted: 1, collected: true, done: true, beamedOut: true });
  });

  it('stops the runner at the gorge wall instead of walking it off the end of the floor', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = playLevel(level, walkLeft, 10);
    expect(onFloor(play)).toBe(true);
  });

  it('raises the stones by contributions in a year with nothing merged', () => {
    const figures = EDGE_CASES.nothingMerged;
    const levels = storyLevels(figures, STORY_CONTEXT, archetype(figures, 'code'), 'code');
    expect(levels.find(({ id }) => id === 'big-climb')?.months).toEqual(figures.monthlyContributions);
  });

  it.each([
    ['guardian', FIXTURES.guardian.figures, 18],
    ['maximum', FIXTURES.maximum.figures, 53],
  ] as const)('lifts the %s year’s peak stone %i pixels, a heavy year scaled to fit the gorge', (_, figures, rise) => {
    const { peak } = createPlay(levelOf(figures)).level as BigClimbLevel;
    expect(peak.rest - peak.top).toBe(rise);
  });

  it('leaves the stones unread and the peak down while the runner stands on the floor', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = playLevel(level, () => ({}), 5);
    expect({ counted: level.counted, lifted: level.peak.lift, done: play.level.done }).toEqual({
      counted: 0,
      lifted: 0,
      done: false,
    });
  });

  it.each([
    ['desktop', 1280, 720, 1],
    ['wide desktop', 1920, 1080, 1],
    ['landscape phone', 852, 393, 3],
    ['small landscape phone', 667, 375, 2],
    ['tablet', 1180, 820, 2],
  ] as const)('shows the service lift at arrival on a %s', (_, width, height, dpr) => {
    const { W, H } = viewOf(width, height, dpr);
    const level = levelOf(FIXTURES.guardian.figures);
    const play = atMoment(level, 'arrival', bigClimbRoute(), { view: { W, H } });
    const { lift } = level;

    expect(lift.x).toBeLessThan(play.cam + W);
    expect(lift.x + lift.w).toBeGreaterThan(play.cam);
    expect(lift.cur).toBeGreaterThan(play.camY);
    expect(lift.cur).toBeLessThan(play.camY + H);
  });

  it('reads each month of a collaboration year in contributions as the lift passes it', () => {
    const { designer } = COLLABORATION_CASES;
    const story = storyOf(
      'big-climb',
      designer.figures,
      { reader: designer.subject, gitlabYear: FIXTURE_YEAR },
      'collaboration',
    );
    const play = playLevel(bigClimb(story), liftRoute(), 40);

    expect(toasts(play)).toEqual(expect.arrayContaining(['Jan · 39 contributions', 'Sep · your peak']));
    expect(toasts(play).join(' ')).not.toMatch(/change/);
  });
});
