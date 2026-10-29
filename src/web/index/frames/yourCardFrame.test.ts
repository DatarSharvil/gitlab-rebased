import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURES, linesWithheld } from './figureFixtures';
import { shownCopy, spoken } from './frameCopy';
import {
  BARCODE_WIDTH,
  barcodeBars,
  CARD_SCENE,
  handleSize,
  roadCard,
  YOUR_CARD_EYEBROW,
  yourCardCopy,
} from './yourCardFrame';

describe('the your card copy', () => {
  it('thanks the reader for keeping the main road open, as the quest map closes', () => {
    const { headline, body } = shownCopy(yourCardCopy());
    expect(spoken(headline)).toBe('You kept the main road open.');
    expect(headline).toContainEqual({ text: 'main road', key: true, dim: false });
    expect(body[0]?.[0]).toMatch(/^Thank you for building with GitLab this year\./);
  });

  it('names the main road in its eyebrow', () => {
    expect(YOUR_CARD_EYEBROW).toBe('THE MAIN ROAD');
  });
});

describe('the reader’s card on the main road', () => {
  const guardian = roadCard(FIXTURES.guardian.figures, 'priya.raman', '2026');

  it('carries the handle, the archetype and its place among the six', () => {
    expect(guardian).toMatchObject({
      handle: '@priya.raman',
      archetype: 'guardian',
      title: 'The Guardian',
      edition: '01/06 · Rebased 2026',
      serial: 'RB26-0034',
      digits: '26000034 010326',
    });
  });

  it('shows what was shipped, reviewed, the peak month and the longest streak', () => {
    expect(guardian.stats.map(({ value, label }) => [value, label])).toEqual([
      ['34', 'shipped'],
      ['103', 'reviewed'],
      ['Mar', 'peak month'],
      ['14d', 'day streak'],
    ]);
  });

  it('leaves out a peak month that never came and a streak the run withheld, never filling them', () => {
    expect(roadCard(EDGE_CASES.nothingMerged, 'x', '2026').stats.map(({ label }) => label)).toEqual([
      'shipped',
      'reviewed',
      'day streak',
    ]);
    const noStreak = roadCard({ ...FIXTURES.guardian.figures, longestStreak: null }, 'x', '2026');
    expect(noStreak.stats.map(({ label }) => label)).toEqual(['shipped', 'reviewed', 'peak month']);
  });

  it('badges each archetype with the figure that earned it', () => {
    const badges = (['guardian', 'mentor', 'engine', 'pioneer', 'refactorer', 'artisan'] as const).map(
      (key) => roadCard(FIXTURES[key].figures, 'x', '2026').kpi,
    );
    expect(badges).toEqual([
      { figure: '2.6×', label: 'reviews per change' },
      { figure: '1.6×', label: 'reviews per change' },
      { figure: '22', label: 'changes a month' },
      { figure: '5.9×', label: 'added vs removed' },
      { figure: '2.3×', label: 'removed vs added' },
      { figure: '39%', label: 'of code cleared' },
    ]);
  });

  it('leaves the archetype, its title and its badge off when the lines are withheld, drawing the open scene', () => {
    const card = roadCard(linesWithheld(FIXTURES.guardian).figures, 'x', '2026');
    expect(card.archetype).toBeNull();
    expect(card.title).toBeUndefined();
    expect(card.kpi).toBeUndefined();
    expect(card.edition).toBe('Rebased 2026');
    expect(card.scene.length).toBeGreaterThan(0);
    expect(card.scene).not.toEqual(guardian.scene);
  });

  it('draws the archetype’s scene cropped to the card, every run within it', () => {
    for (const { d } of guardian.scene) {
      for (const [, x, y, run] of d.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
        expect(Number(x) + Number(run)).toBeLessThanOrEqual(CARD_SCENE.width);
        expect(Number(y)).toBeLessThan(CARD_SCENE.height);
      }
    }
  });

  it('says the whole card to a screen reader', () => {
    expect(guardian.label).toBe(
      '@priya.raman, The Guardian. 2.6× reviews per change, 34 shipped, 103 reviewed, peak month March, 14-day streak',
    );
  });

  it('prints the same barcode for the same year, within its strip', () => {
    expect(barcodeBars(34103)).toEqual(barcodeBars(34103));
    expect(barcodeBars(34103)).not.toEqual(barcodeBars(1));
    for (const { x } of barcodeBars(34103)) expect(x).toBeLessThan(BARCODE_WIDTH);
  });

  it('sets a long handle smaller, within bounds', () => {
    expect(handleSize('@priya')).toBe(6.4);
    expect(handleSize('@aoife.byrne-ni-mhurchu.frontend-foundations')).toBe(3.8);
  });
});
