import { describe, expect, it } from 'vitest';
import { storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { COLLABORATION_CASES, FIXTURE_YEAR, type StoryFixture } from '../../figureFixtures';
import { playLevel } from '../playLevel';
import { STUDIO_SOUNDS } from '../studioSound';
import { studio } from './studio';
import { walkRoute } from './walkRoute';

const { designer, approver } = COLLABORATION_CASES;

const levelOf = ({ subject, figures }: StoryFixture) =>
  studio(storyOf('studio', figures, { reader: subject, gitlabYear: FIXTURE_YEAR }, 'collaboration'));

describe('The studio', () => {
  it.each([
    ['a designer, counting designs', designer, 40, 8, 40],
    ['an approver, counting approvals', approver, 40, 0, 80],
  ] as const)(
    'stamps every approval and hangs every design of %s, then beams out',
    (_, year, stamps, easels, counted) => {
      const level = levelOf(year);
      const play = playLevel(level, walkRoute(), 40);

      expect({
        stamped: level.punched,
        easels: level.easels.length,
        hung: level.hung,
        counted: level.counted,
        done: play.level.done,
        collectible: play.level.geometry.collectible,
        beamedOut: play.beamedOut,
      }).toEqual({ stamped: stamps, easels, hung: easels, counted, done: true, collectible: null, beamedOut: true });
      expect(toasts(play)).toEqual(['Signed off']);
    },
  );

  it('plays its own music, sounds each stamp and each easel, and signs off once', () => {
    const level = levelOf(designer);
    const play = playLevel(level, walkRoute(), 40);
    const asked = play.events.flatMap((event) => (event.kind === 'sound' ? [event.sound] : []));

    expect(level.ambient).toBe(STUDIO_SOUNDS.ambient);
    expect({
      stamps: asked.filter((sound) => sound === STUDIO_SOUNDS.stamp).length,
      hung: asked.filter((sound) => sound === STUDIO_SOUNDS.hung).length,
      signed: asked.filter((sound) => sound === STUDIO_SOUNDS.signed).length,
    }).toEqual({ stamps: level.punched, hung: level.easels.length, signed: 1 });
  });
});
