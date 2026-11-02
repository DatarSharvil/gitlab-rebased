import { describe, expect, it } from 'vitest';
import { storyPainter } from '~/web/index/storyPainter';
import { recordingCanvas } from '~/web/testing/recordingCanvas';
import { type Gathering, gatheringOf, hudOf, surfaceOf } from './runShown';

const UNTIL = '2026-10-23T14:00:00.000Z';

describe('what a server run is drawn as', () => {
  it.each([
    ['no run asked for', undefined, { kind: 'rest' }],
    ['a queued run, by its place', { state: 'queued', position: 3, of: 9 }, { kind: 'queued', position: 3, of: 9 }],
    ['a running one, by its sets', { state: 'running', sets: 4, of: 9 }, { kind: 'sets', done: 4, of: 9, held: false }],
    ['one waiting on GitLab, held', { state: 'waiting', until: UNTIL, sets: 4, of: 9 }, { kind: 'sets', done: 4, of: 9, held: true }], // biome-ignore format: one case a line
    ['a stored one, whole', { state: 'stored', at: '/a-viewer/2026', of: 9 }, { kind: 'whole', of: 9 }],
    ['a stopped one', { state: 'stopped' }, { kind: 'stopped' }],
  ] as const)('is %s', (_case, run, drawn) => {
    expect(gatheringOf(run)).toEqual(drawn);
  });
});

describe('the HUD', () => {
  it.each([
    ['a queued run by its place', { kind: 'queued', position: 3, of: 9 }, 'QUEUE 03'],
    ['a running one by its record sets', { kind: 'sets', done: 4, of: 9, held: false }, 'RECORD SETS 04 / 09'],
    ['one GitLab holds as held', { kind: 'sets', done: 4, of: 9, held: true }, 'HELD 04 / 09'],
    ['a stored one as gathered', { kind: 'whole', of: 9 }, 'GATHERED 09 / 09'],
    ['a place past 99 in full', { kind: 'queued', position: 120, of: 9 }, 'QUEUE 120'],
  ] as const)('reads %s', (_case, gathering, hud) => {
    expect(hudOf(gathering)).toBe(hud);
  });

  it.each([
    ['no run asked for', { kind: 'rest' }],
    ['a stopped one', { kind: 'stopped' }],
  ] as const)('reads nothing for %s', (_case, gathering) => {
    expect(hudOf(gathering)).toBeUndefined();
  });
});

describe('the stage a service page stands on', () => {
  const RUNS: readonly [string, Gathering][] = [
    ['queued', { kind: 'queued', position: 3, of: 9 }],
    ['gathering', { kind: 'sets', done: 4, of: 9, held: false }],
    ['held', { kind: 'sets', done: 4, of: 9, held: true }],
    ['stored', { kind: 'whole', of: 9 }],
  ];

  const paint = (gathering: Gathering, width: number, height: number, still: boolean) => {
    const ground = recordingCanvas();
    const stage = recordingCanvas();
    const painter = storyPainter(
      { ground: ground.canvas, stage: stage.canvas },
      (w, h) => recordingCanvas(w, h).canvas,
    );
    const { stages, frame, progress } = surfaceOf(gathering);
    painter({ stages, frame, progress, width, height, ratio: 1, time: 2, still, forced: false });
    const drawing = ({ call }: { call: string }) => call !== 'setTransform' && call !== 'clearRect';
    return { ground: ground.drawn.filter(drawing), stage: stage.drawn.filter(drawing) };
  };

  it.each(RUNS)('is the sunset with its HUD, and no road or lead block, for a %s run', (_, gathering) => {
    expect(surfaceOf(gathering).hud).toBe(hudOf(gathering));
    for (const [width, height] of [
      [1280, 720],
      [390, 844],
    ] as const) {
      for (const still of [false, true]) {
        const { ground, stage } = paint(gathering, width, height, still);
        expect(ground.some(({ call }) => call === 'drawImage')).toBe(true);
        expect(stage).toEqual([]);
      }
    }
  });
});
