import { describe, expect, it } from 'vitest';
import { type Drawn, recordingCanvas } from '../testing/recordingCanvas';
import { TUFT_INKS } from './backdrop';
import { coverStage } from './frames/coverStage';
import { css, ORANGE, WHITE } from './palette';
import { type FrameStage, stageGeometry, type TextSize } from './stage';
import { headOnScreen, stageMotion } from './stageTween';
import { type StoryScene, storyPainter } from './storyPainter';

const COVER = coverStage();
const ROOM: FrameStage = {
  label: 'a room',
  side: 'right',
  road: 5,
  key: { lines: ['one star = one project'] },
  marks: () => [
    { kind: 'square', x: -3, y: 0, size: 1, colour: WHITE, alpha: 1 },
    { kind: 'square', x: 3, y: 0, size: 1.3, colour: WHITE, alpha: 1 },
    {
      kind: 'pixels',
      x: 0,
      y: -3,
      colour: WHITE,
      alpha: 1,
      pixels: [
        { x: 0, y: 0, colour: ORANGE },
        { x: 1, y: 2, colour: ORANGE },
      ],
    },
  ],
};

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
  const made: { width: number; height: number }[] = [];
  const paint = storyPainter({ ground: ground.canvas, stage: stage.canvas }, (width, height) => {
    made.push({ width, height });
    return recordingCanvas(width, height).canvas;
  });
  return {
    made,
    tick: (at: StoryScene) => {
      ground.drawn.length = stage.drawn.length = 0;
      const animates = paint(at);
      return { ground: [...ground.drawn], stage: [...stage.drawn], animates };
    },
  };
};

const fills = (drawn: readonly Drawn[]) => drawn.filter(({ call }) => call === 'fillRect');

const painting = (drawn: readonly Drawn[]) =>
  drawn.filter(({ call }) => call !== 'setTransform' && call !== 'clearRect');

const marking = (marks: FrameStage['marks']): FrameStage => ({ label: '', side: 'left', marks });

const PHONE = { width: 390, height: 844 };

const settledOn = (stage: FrameStage, at: Partial<StoryScene> = {}) =>
  painted().tick({ ...scene([{ ...stage, key: undefined }], 0, 1), still: true, ...at }).stage;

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
  it('paints nothing on a stage not laid out yet, as the client router mounts it', () => {
    const { ground, stage } = painted().tick({ ...scene([ROOM, ROOM], 1, 0.5), width: 0, height: 0 });

    expect(painting([...ground, ...stage])).toEqual([]);
  }, 1000);

  it('holds the stage and the ground still under reduced motion, whatever the time', () => {
    const { tick } = painted();
    const still = { ...scene([COVER, ROOM], 1, 0.4), still: true };

    tick({ ...still, time: 1 });
    const held = tick({ ...still, time: 2 });

    expect(fills(held.stage).length).toBeGreaterThan(0);
    expect(held.ground.some(({ call }) => call === 'drawImage')).toBe(true);
    expect(tick({ ...still, time: 7.3 })).toEqual(held);
  });

  it('asks to be drawn again while a room is on stage, and not once the card has cleared it or motion is reduced', () => {
    const stages = [COVER, ROOM, { label: '', side: 'right' as const, scene: 'cleared' as const }];
    const animates = (frame: number, progress: number, still = false) =>
      painted().tick({ ...scene(stages, frame, progress), still }).animates;

    expect([animates(1, 1), animates(2, 0.3), animates(2, 1)]).toEqual([true, true, false]);
    expect(animates(1, 1, true)).toBe(false);
  });

  it('lays the land under a content frame, and paints neither canvas in forced colours', () => {
    const tick = (forced: boolean) => painted().tick({ ...scene([COVER, ROOM, ROOM], 2, 1), forced });
    const { ground, stage } = tick(true);

    expect(blits(tick(false).ground, 'source-over')).toHaveLength(1);
    expect(painting([...ground, ...stage])).toEqual([]);
  });

  describe('the land', () => {
    const STAGES = [COVER, ROOM, { ...ROOM, side: 'left' as const }, ROOM];
    const lands = (made: readonly { width: number; height: number }[]) => made.filter(({ height }) => height > 400);

    it('copies only the rows on screen, a pixel per cell scaled up to the cell, on whole pixels', () => {
      const [land] = blits(painted().tick({ ...scene(STAGES, 2, 1), still: true }).ground, 'source-over');
      const [, sx, sy, columns, rows, dx, dy, width, height] = (land?.args ?? []).map(Number);
      expect({ sx, dx, columns, width }).toEqual({ sx: 0, dx: 0, columns: 240, width: 1440 });
      expect(height).toBe((rows ?? 0) * 6);
      expect(rows).toBeLessThanOrEqual(900 / 6 + 2);
      expect(sy).toBe(430 - 75);
      expect(Number.isInteger(dy)).toBe(true);
    });

    it('strokes the land’s # tufts over it in their quiet inks, on whole pixels, only those on screen', () => {
      const inks = TUFT_INKS.map((ink) => css(ink));
      const { ground } = painted().tick({ ...scene(STAGES, 2, 1), still: true });
      const strokes = fills(ground).filter(({ fill }) => inks.includes(String(fill)));
      expect(strokes.length).toBeGreaterThan(0);
      for (const { args } of strokes) {
        const [x = 0, y = 0, width = 0, height = 0] = args.map(Number);
        expect([x, y, width, height].every(Number.isInteger)).toBe(true);
        expect(Math.min(width, height)).toBe(1);
        expect(y).toBeGreaterThan(-40);
        expect(y).toBeLessThan(900 + 40);
      }
    });

    it('builds the land once, and not again as an address bar collapses and the height alone changes', () => {
      const { tick, made } = painted();
      for (const [height, time] of [
        [844, 1],
        [780, 1.1],
        [844, 2],
      ] as const) {
        tick({ ...scene(STAGES, 2, 1), ...PHONE, height, time });
      }
      expect(lands(made)).toHaveLength(1);
    });

    it.each([
      ['a phone', 390, [844, 832, 568, 1400, 844]],
      ['a desktop', 1440, [900, 890, 600, 1600, 900]],
    ] as const)(
      'never builds it again for a height change, small or large, on %s, moving or still',
      (_, width, heights) => {
        for (const still of [false, true]) {
          const { tick, made } = painted();
          heights.forEach((height, at) => {
            tick({ ...scene(STAGES, 2, 1), width, height, time: 1 + at, still });
          });
          expect(lands(made)).toHaveLength(1);
        }
      },
    );

    it('builds it again for a new column count once the width has settled, holding the old land meanwhile', () => {
      const { tick, made } = painted();
      tick({ ...scene(STAGES, 2, 1), time: 1 });
      const meanwhile = tick({ ...scene(STAGES, 2, 1), width: 1200, time: 1.1 });
      expect(lands(made).map(({ width }) => width)).toEqual([240]);
      expect(blits(meanwhile.ground, 'source-over')).toHaveLength(1);
      expect(meanwhile.animates).toBe(true);
      tick({ ...scene(STAGES, 2, 1), width: 1200, time: 1.5 });
      expect(lands(made).map(({ width }) => width)).toEqual([240, 200]);
    });

    it('builds it at once under reduced motion, as nothing would come back to build it later', () => {
      const { tick, made } = painted();
      tick({ ...scene(STAGES, 2, 1), still: true });
      tick({ ...scene(STAGES, 2, 1), ...PHONE, still: true });
      expect(lands(made).map(({ width }) => width)).toEqual([240, 78]);
    });

    it('fades away with the road after the village, leaving the blank stage bare', () => {
      const BLANK: FrameStage = { label: '', side: 'right' };
      const at = (frame: number, progress: number) =>
        blits(painted().tick({ ...scene([...STAGES, BLANK, BLANK], frame, progress) }).ground, 'source-over');
      expect(at(4, 0.3)[0]?.alpha).toSatisfy((alpha: number) => alpha > 0 && alpha < 1);
      expect(at(5, 1)).toEqual([]);
    });
  });

  it('draws the road and the room on whole pixels, on any screen', () => {
    const stages = [COVER, ROOM, { ...ROOM, side: 'left' as const, road: 7 }];
    for (const at of [{}, PHONE]) {
      for (const [frame, progress] of [
        [1, 1],
        [2, 0.3],
        [2, 1],
      ] as const) {
        const drawn = painted().tick({ ...scene(stages, frame, progress), ...at }).stage;
        const solid = drawn.filter(({ call, fill }) => call === 'fillRect' && typeof fill === 'string');
        expect(solid.length).toBeGreaterThan(10);
        for (const { args } of solid) {
          expect(args.slice(0, 2).map(Number).every(Number.isInteger)).toBe(true);
        }
      }
    }
  });

  it.each([
    ['a desktop', { width: 1440, height: 900 }, 10],
    ['a phone', PHONE, 2],
  ] as const)('draws no lane down the road on %s: the road is only the channel cut through the land', (_, at, band) => {
    const stages = [COVER, ROOM, ROOM, ROOM];
    for (const [frame, progress] of [
      [2, 1],
      [3, 0.3],
    ] as const) {
      const drawn = painted().tick({ ...scene(stages, frame, progress), ...at }).stage;
      const lane = drawn.filter(
        ({ call, args, fill }) => call === 'fillRect' && Number(args[2]) === band && fill === 'rgb(244,240,248)',
      );
      expect(lane).toEqual([]);
    }
  });

  describe('the lead block’s comet tail', () => {
    const STAGES = [COVER, ROOM, ROOM, ROOM];
    const geometry = stageGeometry(1440, 900);
    const CELL = 6;
    const at = (progress: number, time: number, more: Partial<StoryScene> = {}) => ({
      ...scene(STAGES, 2, progress),
      time,
      ...more,
    });
    const headAt = ({ frame, progress, still }: StoryScene) =>
      headOnScreen(stageMotion(STAGES, frame, progress, geometry, still), geometry) ?? { x: 0, y: 0 };
    const keyOf = ({ call, args, fill, alpha }: Drawn) => JSON.stringify({ call, args, fill, alpha });
    const tailAfter = (moves: readonly StoryScene[], now: StoryScene) => {
      const { tick } = painted();
      for (const move of moves) tick(move);
      const bare = fills(painted().tick(now).stage).map(keyOf);
      return fills(tick(now).stage).filter((drawn) => {
        const found = bare.indexOf(keyOf(drawn));
        if (found >= 0) bare.splice(found, 1);
        return found < 0;
      });
    };
    const walking = [at(0.2, 1), at(0.22, 1.016), at(0.24, 1.033), at(0.26, 1.05)];

    it('trails sparkles behind the star while it travels down the road, on whole pixels', () => {
      const tail = tailAfter(walking.slice(0, -1), walking.at(-1) ?? at(0, 0));
      const head = headAt(walking.at(-1) ?? at(0, 0));
      expect(headAt(walking[0] ?? at(0, 0)).y).toBeLessThan(head.y);
      expect(tail.length).toBeGreaterThan(3);
      for (const { args, alpha } of tail) {
        const [x, y, width, height] = args.map(Number);
        expect([x, y].every(Number.isInteger)).toBe(true);
        expect(Math.max(width ?? 0, height ?? 0)).toBeLessThanOrEqual(CELL);
        expect(alpha).toBeGreaterThan(0);
        expect(y).toBeLessThan(head.y);
      }
    });

    it('scatters bigger sparkles a few cells either side of the road, more of them than steps taken', () => {
      const tail = tailAfter(walking.slice(0, -1), walking.at(-1) ?? at(0, 0));
      const head = headAt(walking.at(-1) ?? at(0, 0));
      const xs = tail.map(({ args }) => Number(args[0]) - head.x);
      expect(tail.length).toBeGreaterThan(40);
      expect(Math.min(...xs)).toBeLessThan(-3 * CELL);
      expect(Math.max(...xs)).toBeGreaterThan(3 * CELL);
      expect(tail.some(({ args }) => Number(args[2]) >= CELL / 2)).toBe(true);
    });

    it('keeps the tail a few cells long, however fast the star moves', () => {
      const now = at(0.5, 1.016);
      const head = headAt(now);
      const tail = tailAfter([at(0.1, 1)], now);
      expect(tail.length).toBeGreaterThan(3);
      for (const { args } of tail) {
        const [x = 0, y = 0] = args.map(Number);
        expect(Math.hypot(x - head.x, y - head.y)).toBeLessThan(12 * CELL);
      }
    });

    it('fades the tail to nothing within a fraction of a second once the star rests', () => {
      const rest = (time: number) => at(0.26, time);
      expect(tailAfter(walking, rest(1.15)).length).toBeGreaterThan(0);
      expect(tailAfter(walking, rest(1.7))).toEqual([]);
    });

    it('shows only the star while it rests', () => {
      expect(tailAfter([at(0.7, 1), at(0.7, 1.1)], at(0.7, 1.2))).toEqual([]);
    });

    it('draws no tail under reduced motion', () => {
      const still = { still: true };
      expect(
        tailAfter([at(0.2, 1, still), { ...scene(STAGES, 1, 1), time: 1.02, still: true }], at(0.3, 1.04, still)),
      ).toEqual([]);
      expect(
        tailAfter([{ ...scene(STAGES, 1, 1), time: 1, still: true }], {
          ...scene(STAGES, 2, 1),
          time: 1.02,
          still: true,
        }),
      ).toEqual([]);
    });
  });

  describe('the cover', () => {
    const STORY = [COVER, ROOM, ROOM];
    const geometry = stageGeometry(1440, 900);
    const shapes = (drawn: readonly Drawn[]) =>
      drawn.filter(({ call, fill }) => call === 'fillRect' && typeof fill === 'string');

    it('opens on the sunset, the land below its horizon and the lead block a star in the sky', () => {
      const { ground, stage } = painted().tick({ ...scene(STORY, 0, 0), still: true });
      const star = headOnScreen(stageMotion(STORY, 0, 0, geometry, true), geometry);

      expect(blits(ground, 'source-over')).toHaveLength(2);
      expect(shapes(stage).length).toBeGreaterThan(4);
      for (const { args } of shapes(stage)) {
        expect(Math.abs(Number(args[0]) - (star?.x ?? 0))).toBeLessThan(40);
        expect(Math.abs(Number(args[1]) - (star?.y ?? 0))).toBeLessThan(40);
      }
    });

    it('leaves the sky behind once the road is far below it', () => {
      const { ground } = painted().tick({ ...scene([...STORY, ROOM], 3, 1), still: true });
      expect(blits(ground, 'source-over')).toHaveLength(1);
    });

    it('stands a sky with no road after it on its own, with no land, road or lead block', () => {
      const { ground, stage } = painted().tick(scene([COVER], 0, 0.5));
      expect(blits(ground, 'source-over')).toHaveLength(1);
      expect(painting(stage)).toEqual([]);
    });

    it('twinkles while motion is allowed, and holds the sky still under reduced motion', () => {
      const { tick } = painted();
      const still = { ...scene([COVER], 0, 0), still: true };
      expect(painted().tick(scene([COVER], 0, 0)).animates).toBe(true);
      expect(tick({ ...still, time: 1 }).animates).toBe(false);
      expect(tick({ ...still, time: 4.2 })).toEqual(tick({ ...still, time: 9.7 }));
    });
  });

  it('erases the stage as a cleared frame hops in', () => {
    const { stage } = painted().tick(scene([COVER, ROOM, { ...ROOM, scene: 'cleared', road: undefined }], 2, 0.3));
    const erase = stage.find(({ blend }) => blend === 'destination-out');
    expect(erase).toMatchObject({ call: 'fillRect', args: [0, 0, 1440, 900], blend: 'destination-out' });
    expect(erase?.alpha).toSatisfy((alpha: number) => alpha > 0 && alpha < 1);
  });

  describe('sets a mark’s text', () => {
    it('by the size it names: 11px a label and 10px a caption, two smaller on a phone', () => {
      const stage = marking(() => [textMark('label', 'label'), textMark('caption', 'caption')]);

      expect(textsOf(stage).map(({ px }) => px)).toEqual([11, 10]);
      expect(textsOf(stage, PHONE).map(({ px }) => px)).toEqual([9, 8]);
    });

    it('in capitals, as the source’s labels are', () => {
      const stage = marking(() => [textMark('first merge request', 'label')]);
      expect(textsOf(stage).map(({ text }) => text)).toEqual(['FIRST MERGE REQUEST']);
    });

    it('as the stage’s narrow marks on a phone', () => {
      const stage = {
        ...marking(() => [textMark('biggest', 'label'), textMark('next', 'caption')]),
        narrow: { marks: () => [textMark('biggest', 'label')] },
      };
      expect(textsOf(stage).map(({ text }) => text)).toEqual(['BIGGEST', 'NEXT']);
      expect(textsOf(stage, PHONE).map(({ text }) => text)).toEqual(['BIGGEST']);
    });
  });
});
