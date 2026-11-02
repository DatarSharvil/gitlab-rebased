import { describe, expect, it } from 'vitest';
import { type Gathering, meterClock, meterHead } from './meter';

const REST_X = 822;

describe('the clock the lights, the fog’s drift and the head move by', () => {
  const RUNNING = { kind: 'sets', done: 4, of: 9, held: false } as const;
  const HELD = { ...RUNNING, held: true } as const;
  const FRAME = 1 / 60;

  const ticked = (drift: ReturnType<typeof meterClock>, from: number, to: number, gathering: Gathering) => {
    let at = drift(from, gathering);
    for (let time = from + FRAME; time <= to + FRAME / 2; time += FRAME) at = drift(time, gathering);
    return at;
  };

  it('keeps time with the scene while the run goes', () => {
    expect(ticked(meterClock(), 10, 10.5, RUNNING)).toBeCloseTo(0.5);
  });

  it('stands still while GitLab holds the run, and goes on from there, not from the scene’s time', () => {
    const drift = meterClock();
    const held = ticked(drift, 10, 10.5, RUNNING);

    expect(ticked(drift, 10.5, 40, HELD)).toBe(held);
    expect(ticked(drift, 40, 40.25, RUNNING)).toBeCloseTo(held + 0.25);
  });

  it('skips a long gap between frames rather than leaping across it', () => {
    const drift = meterClock();

    drift(10, RUNNING);
    expect(drift(70, RUNNING)).toBeLessThan(1);
  });
});

const sets = (done: number) => ({ kind: 'sets', done, of: 9, held: false }) as const;

describe('where the record-set meter’s head sits', () => {
  it('walks from the screen’s left gutter to where the story rests by the fire', () => {
    const [first, fourth, whole] = [sets(0), sets(4), { kind: 'whole', of: 9 } as const].map((at) =>
      meterHead(REST_X, at),
    );

    expect(first).toBe(16);
    expect(meterHead(REST_X, { kind: 'queued', position: 2, of: 9 })).toBe(first);
    expect(((fourth ?? 0) - (first ?? 0)) / ((whole ?? 0) - (first ?? 0))).toBeCloseTo(4 / 9);
    expect(whole).toBe(REST_X);
  });

  it('goes no further than the fire for a run that reports more than it asked', () => {
    expect(meterHead(REST_X, sets(10))).toBe(REST_X);
  });

  it.each([
    ['no run asked for', { kind: 'rest' }],
    ['a stopped one', { kind: 'stopped' }],
  ] as const)('is not there for %s, the cover being the cover', (_case, gathering) => {
    expect(meterHead(REST_X, gathering)).toBeUndefined();
  });
});
