import { describe, expect, it } from 'vitest';
import { type Drawn, recordingCanvas } from '../testing/recordingCanvas';
import { blankPageStage } from './frames/blankPageStage';
import { coverStage } from './frames/coverStage';
import { FIXTURES } from './frames/figureFixtures';
import { multiplyStage } from './frames/multiplyStage';
import { rhythmStage } from './frames/rhythmStage';
import { togetherStage } from './frames/togetherStage';
import { WHITE } from './palette';
import { type FrameStage, stageCells, stageGeometry, type TextSize } from './stage';
import { type StoryScene, storyPainter } from './storyPainter';

const CELLS = stageCells(12);
const COVER = coverStage(CELLS);
const BLANK_PAGE = blankPageStage(CELLS);
const TOGETHER = togetherStage(stageCells(1_362), FIXTURES.maximum.figures.topCollaborators);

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

const marking = (marks: FrameStage['marks']): FrameStage => ({
  label: '',
  side: 'left',
  cells: stageCells(0),
  place: () => {},
  marks,
});

const PHONE = { width: 390, height: 844 };

const settledOn = (stage: FrameStage, at: Partial<StoryScene> = {}) =>
  painted().tick({ ...scene([{ ...stage, key: undefined }], 0, 1), still: true, forced: true, ...at }).stage;

const textsIn = (drawn: readonly Drawn[]) =>
  drawn
    .filter(({ call }) => call === 'fillText')
    .map(({ args: [text, x], font, align }) => ({ text: String(text), x: Number(x), px: pxIn(font), align }));

const textsOf = (stage: FrameStage, at: Partial<StoryScene> = {}) => textsIn(settledOn(stage, at));

const textMark = (content: string, size: TextSize) =>
  ({ kind: 'text', text: content, size, x: 0, y: 0, colour: WHITE, alpha: 1 }) as const;

const pxIn = (font = '') => Number(/(\d+)px/.exec(font)?.[1]);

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

  it('fogs the ground of a content frame, and leaves the fog and its backdrop out in forced colours', () => {
    const fogged = (forced: boolean) =>
      blits(painted().tick({ ...scene([COVER, BLANK_PAGE], 1, 1), forced }).ground, 'source-over');

    expect(fogged(false)).toHaveLength(1);
    expect(fogged(true)).toEqual([]);
  });

  it('draws every square, disc and outline on the stage on whole pixels', () => {
    const multiply = multiplyStage(stageCells(1_362), FIXTURES.maximum.figures);
    for (const stage of [multiply, TOGETHER]) {
      for (const at of [{}, PHONE]) {
        const drawn = painted().tick({ ...scene([COVER, stage], 1, 0.7), ...at }).stage;
        const solid = drawn.filter(
          ({ call, fill }) => (call === 'fillRect' && typeof fill === 'string') || call === 'strokeRect',
        );
        expect(solid.length).toBeGreaterThan(10);
        for (const { call, args } of solid) {
          const offset = call === 'strokeRect' ? 0.5 : 0;
          expect(
            args
              .slice(0, 2)
              .map((value) => Number(value) - offset)
              .every(Number.isInteger),
          ).toBe(true);
        }
      }
    }
  });

  it('raises the dawn behind the peak month on a wide stage, and leaves it out where a phone’s copy sits above', () => {
    const rhythm = rhythmStage(stageCells(60), [2, 3, 12, 4, 3, 2, 1, 3, 4, 2, 1, 1]);
    const clipped = (at: Partial<StoryScene>) =>
      painted()
        .tick({ ...scene([COVER, rhythm], 1, 1), still: true, ...at })
        .stage.filter(({ call }) => call === 'clip');

    expect(clipped({})).toHaveLength(1);
    expect(clipped(PHONE)).toEqual([]);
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

  describe('sets a mark’s text', () => {
    it('by the size it names: 11px a label and 10px a caption, two smaller on a phone', () => {
      const stage = marking(() => [textMark('label', 'label'), textMark('caption', 'caption')]);

      expect(textsOf(stage).map(({ px }) => px)).toEqual([11, 10]);
      expect(textsOf(stage, PHONE).map(({ px }) => px)).toEqual([9, 8]);
    });

    it('beside its mark, inside the room beside the copy, even the longest name, on any screen', () => {
      for (const [width, height] of [
        [1440, 900],
        [1024, 700],
        [390, 844],
      ] as const) {
        const room = width < 768 ? { from: 16, to: width - 16 } : { from: 16, to: width / 2 };
        for (const time of [0, 7, 19]) {
          for (const { text, x, px, align } of textsOf(TOGETHER, { width, height, time, still: false })) {
            const span = text.length * px * 0.6;
            const start = align === 'right' ? x - span : align === 'center' ? x - span / 2 : x;
            expect(start).toBeGreaterThanOrEqual(room.from - 1e-9);
            expect(start + span).toBeLessThanOrEqual(room.to + 1e-9);
            expect(text.length).toBeGreaterThan(2);
          }
        }
      }
    });

    it('on the side away from the centre, shortening it rather than crossing over', () => {
      const drawn = settledOn(TOGETHER, PHONE);
      const centre = stageGeometry(PHONE.width, PHONE.height).left;
      const discs = drawn.filter(({ call }) => call === 'arc').map(({ args: [x] }) => Number(x));
      const names = textsIn(drawn);

      expect(names.slice(0, discs.length).map(({ align }) => align)).toEqual(
        discs.map((x) => (x >= centre ? 'left' : 'right')),
      );
      expect(names.some(({ text }) => text.endsWith('…'))).toBe(true);
    });
  });

  it('asks the stage again with the mark a mouse or pen rests on', () => {
    const stage = marking(({ hovered }) => [
      { kind: 'circle', x: 2, y: 0, size: 1, colour: WHITE, alpha: 1, hover: 0 },
      { kind: 'circle', x: -2, y: 0, size: 1, colour: WHITE, alpha: 1, hover: 1 },
      textMark(`hovered ${hovered}`, 'label'),
    ]);
    const { left, middle, unit } = stageGeometry(1440, 900);
    const hovering = (x: number) => textsOf(stage, { pointer: { x: left + x * unit, y: middle } })[0]?.text;

    expect(hovering(-2)).toBe('hovered 1');
    expect(hovering(2.3)).toBe('hovered 0');
    expect(hovering(12)).toBe('hovered undefined');
  });

  it('thins a scale’s labels where they would collide on a phone, keeping every tick, the first and the total', () => {
    const stage = multiplyStage(stageCells(1_362), { totalMergedMRs: 1_362, monthlyMerges: Array(12).fill(1) });
    const drawn = settledOn(stage, PHONE);
    const labels = textsIn(drawn).map(({ text }) => text);

    expect(labels[0]).toBe('1');
    expect(labels.at(-1)).toBe('1,362');
    expect(labels.length).toBeLessThan(12);
    expect(drawn.filter(({ call, args }) => call === 'fillRect' && args[2] === 5)).toHaveLength(12);
    expect(textsOf(stage).map(({ text }) => text)).toHaveLength(12);
  });
});
