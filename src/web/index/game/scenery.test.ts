import { describe, expect, it } from 'vitest';
import { recordingCanvas, recordingCanvasOf } from '../../testing/recordingCanvas';
import { createPlay, SH } from './engine';
import { contextOf } from './kitDither';
import { boot } from './levels/boot';
import { mirroredRow, reflect } from './scenery';

const reflectedRows = (feetY: number) => {
  const { canvas, drawn } = recordingCanvas(480, 300);
  const play = createPlay(boot({ id: 'boot', name: 'Boot' }));
  play.runner.x = 240;
  play.runner.y = feetY;
  const frame = { X: contextOf(canvas), W: 480, H: 300, T: 0, canvasOf: recordingCanvasOf, sprites: new Map() };
  reflect({ ...frame, cx: 0, cy: 0, play }, recordingCanvasOf(480, 300), 200);
  return drawn.filter(({ call, alpha }) => call === 'fillRect' && alpha === 0.4).map(({ args }) => Number(args[1]));
};

describe('mirroredRow', () => {
  it('draws a runner 20 px above the deck 20 px lower than one standing on it', () => {
    expect(mirroredRow(200, 180, 0) - mirroredRow(200, 200, 0)).toBe(20);
  });

  it('mirrors a runner standing on the deck feet first, 13 px below it', () => {
    expect([mirroredRow(200, 200, SH - 1), mirroredRow(200, 200, 0)]).toEqual([213, 212 + SH]);
  });
});

describe('reflect', () => {
  it('draws no row of a jumping runner below the water band', () => {
    const rows = reflectedRows(150);

    expect(rows.length).toBeGreaterThan(0);
    expect(Math.max(...rows)).toBeLessThan(291);
  });

  it('draws no row of a runner sinking into the water above the waterline', () => {
    const rows = reflectedRows(230);

    expect(rows.length).toBeGreaterThan(0);
    expect(Math.min(...rows)).toBeGreaterThanOrEqual(213);
  });
});
