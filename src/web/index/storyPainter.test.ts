import { describe, expect, it } from 'vitest';
import { type Drawn, recordingCanvas } from '../testing/recordingCanvas';
import { DOT_INK } from './dotGrid';
import { blankPageStage } from './frames/blankPageStage';
import { coverStage } from './frames/coverStage';
import { type FrameStage, stageCells } from './stage';
import { type StoryScene, storyPainter } from './storyPainter';

const CELLS = stageCells(12);
const COVER = coverStage(CELLS);
const BLANK_PAGE = blankPageStage(CELLS);

const scene = (stages: readonly FrameStage[], frame: number, progress: number): StoryScene => ({
  stages,
  frame,
  progress,
  width: 1440,
  height: 900,
  ratio: 2,
  time: 1,
  still: false,
  forced: false,
});

const painted = () => {
  const ground = recordingCanvas();
  const stage = recordingCanvas();
  const paint = storyPainter(
    { ground: ground.canvas, stage: stage.canvas },
    (width, height) => recordingCanvas(width, height).canvas,
  );
  return {
    tick: (at: StoryScene) => {
      ground.drawn.length = stage.drawn.length = 0;
      paint(at);
      return { ground: [...ground.drawn], stage: [...stage.drawn] };
    },
  };
};

const fills = (drawn: readonly Drawn[]) => drawn.filter(({ call }) => call === 'fillRect');

const blits = (drawn: readonly Drawn[], blend: GlobalCompositeOperation) =>
  drawn.filter((draw) => draw.call === 'drawImage' && draw.args.length === 9 && draw.blend === blend);

describe('storyPainter', () => {
  it('holds the stage and the ground still under reduced motion, whatever the time', () => {
    const { tick } = painted();
    const still = { ...scene([COVER, BLANK_PAGE], 1, 0.4), still: true };

    tick({ ...still, time: 1 });
    const held = tick({ ...still, time: 2 });

    expect(fills(held.stage).length).toBeGreaterThan(0);
    expect(fills(held.ground).length).toBeGreaterThan(0);
    expect(tick({ ...still, time: 7.3 })).toEqual(held);
  });

  it('leaves the dot grid out in forced colours', () => {
    const dotted = (forced: boolean) =>
      fills(painted().tick({ ...scene([COVER, BLANK_PAGE], 1, 1), forced }).stage).filter(
        ({ fill }) => fill === DOT_INK,
      );

    expect(dotted(false).length).toBeGreaterThan(100);
    expect(dotted(true)).toEqual([]);
  });

  it('lights the Cover’s ground under the pointer, and not under reduced motion', () => {
    const { tick } = painted();
    const pointed = { ...scene([COVER], 0, 0), pointer: { x: 700, y: 450 } };
    const lit = (at: StoryScene) => blits(tick(at).ground, 'source-over');

    expect(blits(painted().tick(scene([COVER], 0, 0)).ground, 'source-over')).toEqual([]);
    expect(lit(pointed)).toHaveLength(1);
    expect(lit({ ...pointed, time: 2, still: true })).toEqual([]);
  });

  it('leaves a wake behind the lead block once the Cover scrolls, and none under reduced motion', () => {
    const wake = (progress: number, still: boolean) =>
      blits(painted().tick({ ...scene([COVER], 0, progress), still }).ground, 'lighter');

    expect(wake(0.5, false)).toHaveLength(1);
    expect(wake(0, false)).toEqual([]);
    expect(wake(0.5, true)).toEqual([]);
  });

  it('lays the grain onto the cells alone, draws over them, and erases the stage as a cleared frame hops in', () => {
    const { stage } = painted().tick(scene([COVER, { ...BLANK_PAGE, scene: 'cleared' }], 1, 0.3));
    const grain = stage.findIndex(({ blend }) => blend === 'source-atop');
    const erase = stage.at(-1);

    expect(stage[grain]).toMatchObject({ call: 'fillRect', fill: { pattern: expect.anything() } });
    expect(new Set(stage.slice(grain + 1, -1).map(({ blend }) => blend))).toEqual(new Set(['source-over']));
    expect(erase).toMatchObject({ call: 'fillRect', args: [0, 0, 1440, 900], blend: 'destination-out' });
    expect(erase?.alpha).toSatisfy((alpha: number) => alpha > 0 && alpha < 1);
  });
});
