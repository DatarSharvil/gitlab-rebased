import { describe, expect, it } from 'vitest';
import { activeTip, createPlay, type Play } from '../engine';
import { driven, type KeyScript, playLevel } from '../playLevel';
import { type BootLevel, boot } from './boot';
import { bootRoute } from './bootRoute';

const STORY = { id: 'boot', name: 'Boot' } as const;

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

const tipsSeen = (level: BootLevel, keys: KeyScript, seconds: number) => {
  const play = createPlay(level);
  const seen: string[] = [];
  driven(
    play,
    (now) => {
      const id = activeTip(now)?.id;
      if (id && seen.at(-1) !== id) seen.push(id);
      return keys(now);
    },
    seconds,
  );
  return seen;
};

describe('Boot', () => {
  it('teaches and clears every station on a scripted run, then beams out from the pad', () => {
    const level = boot(STORY);
    const play = playLevel(level, bootRoute(), 40);

    expect({
      moved: play.moved,
      jumped: play.jumped,
      doubleJumped: level.djDone,
      glided: level.glideDone,
      collected: level.geometry.collectible?.got,
      booted: level.booted,
      done: level.done,
      beamedOut: play.beamedOut,
    }).toEqual({
      moved: true,
      jumped: true,
      doubleJumped: true,
      glided: true,
      collected: true,
      booted: true,
      done: true,
      beamedOut: true,
    });
    expect(toasts(play)).toEqual(['Boot chip · 1 of 8', 'Runner online']);
  });

  it('shows its in-world tips in the order the level teaches them, each gone once the move is made', () => {
    const route = bootRoute();
    const readerWaits: KeyScript = (now) => (now.T < 2 ? {} : route(now));
    expect(tipsSeen(boot(STORY), readerWaits, 40)).toEqual([
      'run',
      'jump',
      'dj',
      'glide',
      'collectible',
      'boot',
      'pad',
    ]);
  });

  it('holds the double-jump tip back until the single jump over the outcrop has landed', () => {
    const level = boot(STORY);
    const play = createPlay(level);
    const route = bootRoute();
    let shown: { x: number; air: number } | undefined;
    driven(
      play,
      (now) => {
        if (!shown && activeTip(now)?.id === 'dj') shown = { x: now.runner.x, air: now.runner.air };
        return route(now);
      },
      12,
    );
    const { outcrop } = level.stations;

    expect(shown?.air).toBe(0);
    expect(shown?.x).toBeGreaterThan(outcrop.x + outcrop.w);
  });

  it('puts a runner who falls into the pit back on the last solid footing before it', () => {
    const level = boot(STORY);
    const route = bootRoute();
    const { shelf, pit } = (() => {
      level.layout(300);
      return level.stations;
    })();
    let fell = false;
    const play = playLevel(
      level,
      (now) => {
        fell ||= now.level.fall > 0;
        if (fell) return {};
        return now.runner.x <= shelf.x + shelf.w ? route(now) : { right: true };
      },
      20,
    );

    expect(toasts(play)).toContain('Into the water');
    expect({ x: play.runner.x, y: play.runner.y, air: play.runner.air }).toEqual({
      x: pit.x - 10,
      y: level.geometry.PY,
      air: 0,
    });
  });

  it('beams out on Skip level without the moment having happened', () => {
    const level = boot(STORY);
    const play = playLevel(level, (now) => ({ skip: now.T > 1.5 }), 5);

    expect(play.beamedOut).toBe(true);
    expect(level.done).toBe(false);
    expect(play.events).toContainEqual({ kind: 'announce', text: 'Skipping Boot' });
  });

  it('starts over on Restart, the collectible back on its plinth and the runner back at the spawn', () => {
    const level = boot(STORY);
    const again = createPlay(level);
    driven(again, bootRoute(), 12);
    expect(again.got.some(Boolean)).toBe(true);
    driven(again, () => ({ restart: true }), 0.05);

    expect({
      x: again.runner.x,
      got: again.got.some(Boolean),
      collectible: level.geometry.collectible?.got,
      done: level.done,
      booted: level.booted,
    }).toEqual({ x: level.geometry.spawn.x, got: false, collectible: false, done: false, booted: false });
  });

  it('lays the level out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) => {
      const { tips, ...geometry } = createPlay(boot(STORY), { view: { W, H: 300 } }).level.geometry;
      return { ...geometry, tips: tips?.map(({ id, x, y }) => ({ id, x, y })) };
    };
    const narrow = placed(480);

    expect(placed(900)).toEqual(narrow);
    expect(narrow.LW).toBe(1248);
  });
});
