import { describe, expect, it } from 'vitest';
import { type StoryScene, storyPainter } from '../index/storyPainter';
import { type Drawn, recordingCanvas } from '../testing/recordingCanvas';
import { TITLE_BACKDROP } from './titleBackdrop';

const scene = (at: Partial<StoryScene> = {}): StoryScene => ({
  stages: TITLE_BACKDROP,
  frame: 0,
  progress: 0,
  width: 1440,
  height: 900,
  ratio: 2,
  time: 1,
  still: false,
  forced: false,
  ...at,
});

const painted = () => {
  const ground = recordingCanvas();
  const stage = recordingCanvas();
  const offscreen: Drawn[][] = [];
  const paint = storyPainter({ ground: ground.canvas, stage: stage.canvas }, (width, height) => {
    const made = recordingCanvas(width, height);
    offscreen.push(made.drawn);
    return made.canvas;
  });
  return (at: Partial<StoryScene> = {}) => {
    for (const drawn of [ground.drawn, stage.drawn, ...offscreen]) drawn.length = 0;
    paint(scene(at));
    const put = offscreen.flat().find(({ call }) => call === 'putImageData');
    const image = put?.args[0] as ImageData | undefined;
    const pixels = image && { width: image.width, data: Uint8ClampedArray.from(image.data) };
    return { ground: [...ground.drawn], stage: [...stage.drawn], pixels };
  };
};

const forestShare = ({ width, data }: { width: number; data: Uint8ClampedArray }, from: number, to: number) => {
  const rows = Math.floor(data.length / 4 / width / 4);
  const columns = Array.from({ length: Math.round((to - from) * width) }, (_, at) => Math.round(from * width) + at);
  let seen = 0;
  for (let y = 0; y < rows; y++) for (const x of columns) if (data[(y * width + x) * 4 + 3]) seen++;
  return seen / (rows * columns.length);
};

const forestOver = (seconds: number, at: Partial<StoryScene>) => {
  const tick = painted();
  const frames = Array.from({ length: seconds * 10 }, (_, step) => tick({ ...at, time: 1 + step / 10 }).pixels);
  return { first: frames[0], last: frames.at(-1) };
};

const marks = (drawn: readonly Drawn[]) => drawn.filter(({ call }) => call !== 'setTransform' && call !== 'clearRect');

describe('the title backdrop', () => {
  it('draws no road and no lead block', () => {
    expect(marks(painted()().stage)).toEqual([]);
  });

  it('lights the forest behind a centred title on a desktop and a phone, and veils none of it', () => {
    for (const at of [{}, { width: 390, height: 844 }]) {
      const { ground, pixels } = painted()({ ...at, still: true });
      if (!pixels) throw new Error('no forest painted');

      expect(forestShare(pixels, 0.25, 0.5)).toBeGreaterThan(0.08);
      expect(forestShare(pixels, 0.5, 0.75)).toBeGreaterThan(0.08);
      expect(ground.filter(({ blend }) => blend === 'destination-out')).toEqual([]);
    }
  });

  it('drifts the forest, and holds it still under reduced motion', () => {
    const moving = forestOver(3, {});
    const still = forestOver(3, { still: true });

    expect(moving.last).not.toEqual(moving.first);
    expect(still.first).toBeDefined();
    expect(still.last).toEqual(still.first);
  });

  it('paints nothing in forced colours', () => {
    const { ground, stage } = painted()({ forced: true });

    expect([...marks(ground), ...marks(stage)]).toEqual([]);
  });
});
