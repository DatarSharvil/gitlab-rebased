import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { stageCells } from '../stage';
import { doublings, multipliedAt, multiplyStage } from './multiplyStage';

const EVEN = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];

const stageFor = (totalMergedMRs: number, monthlyMerges = EVEN) =>
  multiplyStage(stageCells(totalMergedMRs), { totalMergedMRs, monthlyMerges });

const DESKTOP = { arrive: 1, action: 1, time: 0, mobile: false, view: { unit: 26, left: -16, right: 16 } };

const PHONE = { ...DESKTOP, mobile: true, view: { unit: 12, left: -16, right: 16 } };

const marksOf = (totalMergedMRs: number, moment = DESKTOP) => stageFor(totalMergedMRs).marks?.(moment) ?? [];

const labels = (totalMergedMRs: number, moment = DESKTOP) =>
  marksOf(totalMergedMRs, moment).flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []));

const placedFor = (totalMergedMRs: number, action: number, monthlyMerges = EVEN) =>
  placed(stageFor(totalMergedMRs, monthlyMerges), action);

describe('the Multiply stage', () => {
  it('settles one square per merged merge request into a disc on the left, the lead block on the last', () => {
    const stage = stageFor(212);
    const cells = placedFor(212, 1);
    expect(stage.side).toBe('left');
    expect(cells).toHaveLength(212);
    expect(stage.lead).toBe(211);
    expect(new Set(cells.map(({ x, y }) => `${x},${y}`)).size).toBe(212);
    const radii = cells.map(({ x, y }) => Math.hypot(x, y));
    expect(Math.max(...radii)).toBeLessThan(9);
    expect(radii[0]).toBeLessThan(radii[211] ?? 0);
    expect(cells.every(({ scale, alpha }) => scale === 1 && alpha === 1)).toBe(true);
  });

  it('fits a year past 400 merge requests into the same disc, one square for several', () => {
    const cells = placedFor(1_362, 1);
    expect(cells).toHaveLength(341);
    expect(stageFor(1_362).lead).toBe(340);
    expect(Math.max(...cells.map(({ x, y }) => Math.hypot(x, y)))).toBeLessThanOrEqual(13);
  });

  it('splits from the single first square, each square leaving its parent as the count doubles', () => {
    const start = placedFor(212, 0);
    expect(start.slice(1).every(({ alpha }) => alpha === 0)).toBe(true);
    expect(start[0]).toMatchObject({ x: 0, y: 0, alpha: 1 });

    const midway = placedFor(212, 0.5);
    const shown = midway.filter(({ alpha }) => alpha > 0.99).length;
    expect(shown).toBeGreaterThan(4);
    expect(shown).toBeLessThan(212);
    const hidden = midway.findIndex(({ alpha }) => alpha === 0);
    const parent = placedFor(212, 1)[(hidden - 1) >> 1];
    expect(midway[hidden]).toMatchObject({ x: parent?.x, y: parent?.y });
  });

  it('colours the squares by the month of their merges, January at the centre to December at the rim', () => {
    const springOnly = [0, 0, 5, 5, 0, 0, 0, 0, 0, 0, 0, 0];
    const cells = placedFor(10, 1, springOnly);
    const first = cells[0]?.colour;
    const last = cells[9]?.colour;
    expect(first?.[2]).toBeLessThan(255);
    expect(first?.[2]).toBeGreaterThan(last?.[2] ?? 255);
    expect(last?.[2]).toBeGreaterThan(190);

    const year = placedFor(12, 1);
    expect(year[0]?.colour).toEqual([232, 240, 255]);
    expect(year[11]?.colour).toEqual([255, 190, 140]);
  });

  it('keys a square in plain words, saying when one stands for several, and reads the colour', () => {
    expect(stageFor(212).key?.lines.map(({ text }) => text)).toEqual([
      'each square is one merge request',
      'color runs from january at the center to december at the rim',
    ]);
    expect(stageFor(1_362).key?.lines[0]?.text).toBe('each square is 4 merge requests');
  });

  it('describes the disc for readers who cannot see it', () => {
    expect(stageFor(1).label).toBe(
      'A disc of 1 square, each square is one merge request, from January at the centre to December at the rim',
    );
    expect(stageFor(1_362).label).toBe(
      'A disc of 341 squares, each square is 4 merge requests, doubling from one, from January at the centre to December at the rim',
    );
  });

  describe('draws a doubling scale under the disc', () => {
    it.each([
      [1, [1]],
      [2, [1, 2]],
      [34, [1, 2, 4, 8, 16, 32, 34]],
      [64, [1, 2, 4, 8, 16, 32, 64]],
      [212, [1, 2, 4, 8, 16, 32, 64, 128, 212]],
    ])('that ends at the reader’s own total of %i', (total, steps) => {
      expect(doublings(total)).toEqual(steps);
      expect(labels(total)).toEqual(steps.map(String));
    });

    it.each([1, 212, 400, 1_362, 1_000_000])('clear of a disc of %i, with the key below it', (total) => {
      const rim = Math.max(...placedFor(total, 1).map(({ y }) => y + 0.5));
      const top = Math.min(...marksOf(total).flatMap((mark) => (mark.kind === 'outline' ? [] : [mark.y])));
      expect(top).toBeGreaterThan(rim);
      const key = stageFor(total).key?.y ?? 0;
      expect(key).toBeGreaterThan(Math.max(...marksOf(total).map(({ y }) => y)));
    });

    it('counting merge requests, not squares, when one square stands for several', () => {
      expect(doublings(1_362)).toEqual([1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1_024, 1_362]);
      expect(labels(1_362)).toEqual(['1', '2', '4', '8', '16', '32', '64', '128', '256', '512', '1,024', '1,362']);
    });

    it('thinning its labels where they would collide on a phone, keeping the first and the total', () => {
      const shown = labels(1_362, PHONE);
      expect(shown[0]).toBe('1');
      expect(shown.at(-1)).toBe('1,362');
      expect(shown.length).toBeLessThan(12);
      const ticks = marksOf(1_362, PHONE).filter((mark) => mark.kind === 'square');
      expect(ticks).toHaveLength(12);
    });

    it('marking the step the count has reached, and pulsing a square each time it doubles', () => {
      const midway = marksOf(212, { ...DESKTOP, action: 0.5 });
      const reached = multipliedAt(0.5, 212);
      expect(reached).toBe(35);
      const bold = midway.filter((mark) => mark.kind === 'text' && mark.weight === 600);
      expect(bold.map((mark) => mark.kind === 'text' && mark.text)).toEqual(['32']);
      expect(marksOf(212, { ...DESKTOP, action: 0.67 }).some((mark) => mark.kind === 'outline')).toBe(true);
      expect(marksOf(212).some((mark) => mark.kind === 'outline')).toBe(false);
    });

    it('rolling its count from 1 to the total', () => {
      expect(multipliedAt(0, 212)).toBe(1);
      expect(multipliedAt(0.75, 212)).toBe(212);
      expect(multipliedAt(1, 1_362)).toBe(1_362);
      expect(multipliedAt(1, 0)).toBe(0);
    });
  });
});
