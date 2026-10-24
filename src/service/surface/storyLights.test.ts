import { describe, expect, it } from 'vitest';
import { type GridPoint, stageGeometry } from '~/web/index/stage';
import { type Gathering, gatheringOf, REST, storyLights } from './storyLights';

const UNTIL = '2026-10-23T14:00:00.000Z';

const WIDE = stageGeometry(1440, 900);

const FRAME = 1 / 60;

const lightsAfter = (seconds: number, gathering: Gathering, still = false) => {
  const lights = storyLights();
  let drawn = lights(WIDE, gathering, { now: 0, drift: 0, still });
  for (let now = FRAME; now <= seconds; now += FRAME) drawn = lights(WIDE, gathering, { now, drift: now, still });
  return drawn;
};

const apart = (from: GridPoint, to: GridPoint) => Math.hypot(from.x - to.x, from.y - to.y) / WIDE.unit;

const NEAR = 5;

describe('what a server run is drawn as', () => {
  it.each([
    ['no run asked for', undefined, REST],
    ['a queued run, by its place', { state: 'queued', position: 3 }, { kind: 'queued', position: 3 }],
    ['a running one, by its sets', { state: 'running', sets: 4, of: 9 }, { kind: 'sets', done: 4, of: 9, held: false }],
    ['one waiting on GitLab, held', { state: 'waiting', until: UNTIL, sets: 4, of: 9 }, { kind: 'sets', done: 4, of: 9, held: true }], // biome-ignore format: one case a line
    ['a stopped one', { state: 'stopped' }, { kind: 'stopped' }],
  ] as const)('is %s', (_case, run, drawn) => {
    expect(gatheringOf(run)).toEqual(drawn);
  });

  it('is whole once stored, with every set it last reported', () => {
    const running = gatheringOf({ state: 'running', sets: 8, of: 9 });

    expect(gatheringOf({ state: 'stored', at: '/a-viewer/2026' }, running)).toEqual({ kind: 'whole', of: 9 });
  });

  it('is whole with no sets to land when stored is the first it reported', () => {
    expect(gatheringOf({ state: 'stored', at: '/a-viewer/2026' })).toEqual({ kind: 'whole', of: 0 });
  });
});

describe('where a gather’s points go', () => {
  it('holds every set in its own cluster, away from the lead block, before one is done', () => {
    const { lead, points } = lightsAfter(3, { kind: 'sets', done: 0, of: 9, held: false });

    expect(points).toHaveLength(9 * 22);
    expect(points.every((point) => apart(point, lead) > NEAR)).toBe(true);
  });

  it('lands every set in the lead block once the run is whole', () => {
    const { lead, points } = lightsAfter(6, { kind: 'whole', of: 9 });

    expect(points).toHaveLength(9 * 22);
    expect(points.every((point) => apart(point, lead) < NEAR)).toBe(true);
  });

  it.each([
    [1, 0],
    [4, 3],
  ])('puts the lead block at place %i behind %i points ahead of it, towards the edge', (position, ahead) => {
    const drawn = lightsAfter(6, { kind: 'queued', position });

    expect(drawn.ahead).toHaveLength(ahead);
    expect(drawn.ahead.every(({ x }) => x < drawn.lead.x)).toBe(true);
    expect(drawn.lead.x).toBeGreaterThan(WIDE.right);
    expect(drawn.lead.x).toBeLessThan(WIDE.width);
    expect(drawn.points).toEqual([]);
  });

  it('settles the sets done in the lead block from the first frame under reduced motion', () => {
    const { lead, points } = lightsAfter(0, { kind: 'sets', done: 4, of: 9, held: false }, true);
    const landed = points.filter((point) => apart(point, lead) < NEAR);

    expect(lead).toMatchObject({ x: WIDE.right, y: WIDE.middle });
    expect(landed).toHaveLength(4 * 22);
  });
});
