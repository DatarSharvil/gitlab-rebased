import { describe, expect, it } from 'vitest';
import { landed, placed } from '../../testing/stage';
import { WHITE } from '../palette';
import { stageCells, stageGeometry } from '../stage';
import { blankPageStage } from './blankPageStage';

const settle = (merged: number) => {
  const stage = blankPageStage(stageCells(merged));
  return { stage, out: placed(stage) };
};

describe('the blank-page stage', () => {
  it('sits beside the copy on the right, with the lead block alone and pulsing at the centre', () => {
    const { stage } = settle(39);
    expect(stage.side).toBe('right');
    expect(stage.scene).toBe('alone');
    expect(landed(stage, stageGeometry(1440, 900))).toEqual({ x: 0, y: 0, colour: WHITE });
  });

  it('keeps every cell unseen at the centre in white, ready to multiply out of the lead block', () => {
    const { out } = settle(39);
    expect(out).toHaveLength(39);
    for (const cell of out) {
      expect(cell).toEqual({ x: 0, y: 0, scale: 0, alpha: 0, colour: WHITE });
    }
  });

  it('places the same lone block however large the year, the cells capped as on every frame', () => {
    const { stage, out } = settle(1_000_000);
    expect(out).toHaveLength(400);
    expect(out.every((cell) => cell.alpha === 0)).toBe(true);
    expect(landed(stage, stageGeometry(1440, 900))).toEqual({ x: 0, y: 0, colour: WHITE });
  });

  it('keys the block as the first merge request, and describes it for readers who cannot see it', () => {
    const { stage } = settle(1_400);
    expect(stage.key?.lines).toEqual([
      { text: 'this square is your first merge request', swatch: { colour: WHITE, shape: 'square' } },
    ]);
    expect(stage.label).toBe('A single square of light at the centre: your first merge request of the year');
  });

  it('still lights the block for a year with no merged work, saying it waits for a first merge', () => {
    const { stage, out } = settle(0);
    expect(out).toEqual([]);
    expect(landed(stage, stageGeometry(1440, 900))).toEqual({ x: 0, y: 0, colour: WHITE });
    expect(stage.key?.lines.map(({ text }) => text)).toEqual(['this square is you, before your first merge']);
    expect(stage.label).toBe('A single square of light at the centre, waiting for your first merge request');
  });

  it('stands the lead block in a stone gateway as the room opens', () => {
    const gate = blankPageStage(stageCells(1)).scenery?.({ arrive: 1, action: 1, time: 0 }) ?? [];
    expect(gate).toMatchObject([{ kind: 'sprite', sprite: 'gate', x: 0, alpha: 1 }]);
    expect(blankPageStage(stageCells(1)).scenery?.({ arrive: 0, action: 0, time: 0 })[0]?.alpha).toBe(0);
  });
});
