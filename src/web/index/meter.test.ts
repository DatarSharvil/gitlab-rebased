import { describe, expect, it } from 'vitest';
import { coverStage } from './frames/coverStage';
import { startStage } from './frames/startStage';
import { type Gathering, inkStops, meterClock, meterHead } from './meter';
import { COOL, PEACH } from './palette';
import { type StageGeometry, stageGeometry } from './stage';
import { stageMotion } from './stageTween';

const NO_FIRST_MERGE = { firstMergedOn: null, firstMergedTitle: null };

const DESKTOP = stageGeometry(1440, 900);
const PHONE = stageGeometry(390, 844);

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

const restingSpot = (geometry: StageGeometry) => {
  const { x, head } = stageMotion([coverStage(), startStage(NO_FIRST_MERGE)], 1, 1, geometry, true);
  return x + (head?.x ?? Number.NaN) * geometry.unit;
};

describe('the record-set meter’s ink stops', () => {
  it('stands one where the head will stand for each set still to come, lighting the next', () => {
    const stops = inkStops(DESKTOP, sets(4));

    expect(stops.map(({ x }) => x)).toEqual([5, 6, 7, 8, 9].map((done) => meterHead(DESKTOP, sets(done))));
    expect(stops.map(({ lit }) => lit)).toEqual([true, false, false, false, false]);
  });

  it('keeps the next one lit while GitLab holds the run', () => {
    expect(inkStops(DESKTOP, { ...sets(4), held: true })[0]?.lit).toBe(true);
  });

  it('stands every set’s, none lit, while the run is queued, from the first set’s ink to the last’s', () => {
    const stops = inkStops(DESKTOP, { kind: 'queued', position: 1, of: 9 });

    expect(stops).toHaveLength(9);
    expect(stops.some(({ lit }) => lit)).toBe(false);
    expect([stops[0]?.ink, stops[8]?.ink]).toEqual([PEACH, COOL]);
  });

  it.each([
    ['a stored run', { kind: 'whole', of: 9 }],
    ['no run asked for', { kind: 'rest' }],
    ['a run that reports every set in', sets(9)],
  ] as const)('is none for %s', (_case, gathering) => {
    expect(inkStops(DESKTOP, gathering)).toEqual([]);
  });
});

describe('where the record-set meter’s head sits', () => {
  it.each([
    ['a wide screen', DESKTOP],
    ['a phone', PHONE],
  ])('walks on %s from the road’s left end to where the story rests by the fire', (_case, geometry) => {
    const [first, fourth, whole] = [sets(0), sets(4), { kind: 'whole', of: 9 } as const].map((at) =>
      meterHead(geometry, at),
    );

    expect(first).toBeLessThan(geometry.width / 20);
    expect(meterHead(geometry, { kind: 'queued', position: 2, of: 9 })).toBe(first);
    expect(((fourth ?? 0) - (first ?? 0)) / ((whole ?? 0) - (first ?? 0))).toBeCloseTo(4 / 9);
    expect(whole).toBeCloseTo(restingSpot(geometry));
  });

  it('goes no further than the fire for a run that reports more than it asked', () => {
    expect(meterHead(DESKTOP, sets(10))).toBe(meterHead(DESKTOP, { kind: 'whole', of: 9 }));
  });

  it.each([
    ['no run asked for', { kind: 'rest' }],
    ['a stopped one', { kind: 'stopped' }],
  ] as const)('is not there for %s, the cover being the cover', (_case, gathering) => {
    expect(meterHead(DESKTOP, gathering)).toBeUndefined();
  });
});
