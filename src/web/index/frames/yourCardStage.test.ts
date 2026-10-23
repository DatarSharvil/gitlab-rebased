import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { stageCells, stageGeometry } from '../stage';
import { discLayout } from '../stageLayouts';
import { besideEyebrow } from './coverStage';
import { finaleStage } from './finaleStage';
import { cardKey, yourCardStage } from './yourCardStage';

const finale = () => {
  const cells = stageCells(212);
  return finaleStage({ label: '', side: 'right', cells, place: discLayout(cells.count), lead: 0 });
};

describe('the your card stage', () => {
  it('clears the shared stage as the card arrives, so nothing draws over the card', () => {
    const stage = yourCardStage(finale());
    expect(placed(stage)).toEqual([]);
    expect(stage.scene).toBe('cleared');
    expect(stage.key).toBeUndefined();
  });

  it('keeps the lead block home beside the eyebrow, where the finale landed it', () => {
    const geometry = stageGeometry(1440, 900);
    const lead = yourCardStage(finale()).lead;
    expect(typeof lead).toBe('function');
    if (typeof lead === 'function') expect(lead(geometry)).toEqual(besideEyebrow(geometry));
  });

  it('sets the card on the right, with the copy on the left', () => {
    expect(yourCardStage(finale()).side).toBe('right');
  });

  it('carries the reader’s cells on, so every frame counts the same squares', () => {
    expect(yourCardStage(finale()).cells).toEqual({ count: 212, perCell: 1 });
    expect(yourCardStage(undefined).cells).toEqual({ count: 0, perCell: 1 });
  });
});

describe('the card’s key', () => {
  it('says what a square is, and what the ring’s marks mean when there is a ring', () => {
    expect(cardKey(stageCells(212), true)).toEqual([
      'each square is one merge request',
      'in the ring, a square is a month you mostly shipped, an x one you mostly reviewed, a dot a quiet one',
    ]);
    expect(cardKey(stageCells(0), false)).toEqual([]);
  });
});
