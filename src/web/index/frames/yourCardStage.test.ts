import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { placed } from '../../testing/stage';
import { ARCHETYPE_KEYS } from '../archetype';
import { css, INK } from '../palette';
import { stageCells, stageGeometry } from '../stage';
import { discLayout } from '../stageLayouts';
import { besideEyebrow } from './coverStage';
import { FIXTURES, withheld } from './figureFixtures';
import { finaleStage } from './finaleStage';
import {
  CARD_LOOKS,
  CARD_PITCH,
  CARD_SQUARE,
  cardArt,
  cardKey,
  cardPaint,
  cardSheen,
  SHIMMER_DONE,
  SHIMMER_START,
  shimmerWave,
  yourCardStage,
} from './yourCardStage';

const sourcesOf = (fixture: (typeof FIXTURES)[keyof typeof FIXTURES]) => ({
  ...fixture.figures,
  capabilities: fixture.capabilities,
});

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

describe('the card art', () => {
  it('draws one square per cell of the reader’s imprint, 31px apart about the card’s centre', () => {
    const { cells } = cardArt(sourcesOf(FIXTURES.pioneer), stageCells(FIXTURES.pioneer.figures.totalMergedMRs).count);
    expect(cells).toHaveLength(stageCells(FIXTURES.pioneer.figures.totalMergedMRs).count);
    expect(cells.every(({ x, y }) => (x - 450) % CARD_PITCH === 0 && (y - 450) % CARD_PITCH === 0)).toBe(true);
    expect(cells.every(({ x, y }) => Math.abs(x - 450) <= 13 * 31 && Math.abs(y - 450) <= 13 * 31)).toBe(true);
  });

  it('draws the symbol at full size and the month ring at .62 of it', () => {
    const { cells } = cardArt(sourcesOf(FIXTURES.guardian), 120);
    const sizes = new Set(cells.map(({ size }) => size));
    expect([...sizes].sort()).toEqual([CARD_SQUARE * 0.62, CARD_SQUARE].sort());
  });

  it('fits every fixture, a single square to the 400-cell cap', () => {
    expect(cardArt(sourcesOf(FIXTURES.minimum), 1).cells).toHaveLength(1);
    expect(cardArt(sourcesOf(FIXTURES.maximum), 400).cells).toHaveLength(400);
    expect(cardArt(sourcesOf(FIXTURES.guardian), 0).cells).toEqual([]);
  });

  it('wears the archetype’s look: its material, accent, ink and label', () => {
    for (const key of ARCHETYPE_KEYS) expect(CARD_LOOKS[key].material).toBe(key);
    expect(cardArt(sourcesOf(FIXTURES.pioneer), 10).look).toBe(CARD_LOOKS.pioneer);
    expect(CARD_LOOKS.refactorer).toMatchObject({ accent: '#d8f55a', ink: css(INK) });
    expect(CARD_LOOKS.guardian).toMatchObject({ accent: '#9fb6d6', ink: '#0c0b12' });
  });

  it('falls back to a neutral look when diff statistics are withheld and there is no archetype', () => {
    const art = cardArt({ ...sourcesOf(FIXTURES.guardian), capabilities: withheld('diffStats') }, 50);
    expect(art.look.material).toBeNull();
    expect(art.cells).toHaveLength(50);
    expect(art.cells.every(({ size }) => size === CARD_SQUARE * 0.62)).toBe(true);
  });

  it('says what the card shows, with the square count in words', () => {
    expect(cardArt({ ...sourcesOf(FIXTURES.pioneer), capabilities: EVERY_CAPABILITY }, 1).label).toBe(
      'Your imprint card: The Pioneer’s rocket, in 1 square',
    );
    expect(cardArt({ ...sourcesOf(FIXTURES.guardian), capabilities: withheld('diffStats') }, 212).label).toBe(
      'Your imprint card: a ring of your twelve months, in 212 squares',
    );
    expect(cardArt(sourcesOf(FIXTURES.guardian), 0).label).toBe('Your imprint card, with no merged work on it yet');
  });
});

describe('the card shimmer', () => {
  const { cells, look } = cardArt(sourcesOf(FIXTURES.pioneer), 200);

  it('paints every cell in the look’s ink once the shimmer has passed', () => {
    const painted = cardPaint(cells, look, undefined);
    expect(painted).toHaveLength(200);
    expect(painted.every(({ colour, core }) => colour === look.ink && core === 0)).toBe(true);
  });

  it('reveals the imprint along the shimmer, hiding the cells it has not reached', () => {
    expect(cardPaint(cells, look, SHIMMER_START)).toEqual([]);
    const half = cardPaint(cells, look, 0.5);
    expect(half.length).toBeGreaterThan(0);
    expect(half.length).toBeLessThan(200);
  });

  it('stretches and lights the cells under the wave', () => {
    const lit = cardPaint(cells, look, 0.5).filter(({ core }) => core > 0);
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.every(({ height, width }) => height > width)).toBe(true);
    expect(lit.every(({ colour }) => colour !== look.ink)).toBe(true);
  });

  it('runs from before the first cell to past the last over its play', () => {
    expect(shimmerWave(0)).toBe(SHIMMER_START);
    expect(shimmerWave(1)).toBeCloseTo(SHIMMER_DONE);
    expect(shimmerWave(0.5)).toBeGreaterThan(SHIMMER_START);
  });

  it('sweeps a white sheen across with the wave, faded at both ends', () => {
    expect(cardSheen(SHIMMER_START).peak).toBe(0);
    expect(cardSheen(0.5).peak).toBeCloseTo(0.45, 2);
    expect(cardSheen(SHIMMER_DONE).peak).toBeLessThan(0.1);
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
