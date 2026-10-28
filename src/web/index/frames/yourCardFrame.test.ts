import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURES, linesWithheld, type StoryFixture } from './figureFixtures';
import { shownCopy, spoken } from './frameCopy';
import {
  BARCODE_WIDTH,
  barcodeBars,
  CARD_SCENE,
  CARD_STATS,
  cardFace,
  cardStats,
  handleSize,
  roadCard,
  YOUR_CARD_EYEBROW,
  yourCardCopy,
} from './yourCardFrame';

const sourcesOf = (fixture: StoryFixture) => fixture.figures;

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
      edition: '01/06 · Build Log 2026',
      serial: 'BL26-0034',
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
    expect(card.edition).toBe('Build Log 2026');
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

describe('the card face', () => {
  it('shows the handle, the archetype with its tagline, and since when the reader has been on GitLab', () => {
    const face = cardFace(sourcesOf(FIXTURES.pioneer), FIXTURES.pioneer.subject.username);
    expect(face).toMatchObject({
      handle: `@${FIXTURES.pioneer.subject.username}`,
      role: 'The Pioneer',
      tagline: 'Long-haul finisher',
    });
    expect(cardFace(sourcesOf(FIXTURES.guardian), 'g').since).toBe('since Apr 2019');
  });

  it('gives every archetype its own tagline', () => {
    const taglines = [
      FIXTURES.guardian,
      FIXTURES.mentor,
      FIXTURES.engine,
      FIXTURES.pioneer,
      FIXTURES.refactorer,
      FIXTURES.artisan,
    ].map((fixture) => cardFace(sourcesOf(fixture), 'x').tagline);
    expect(taglines).toEqual([
      'Pipeline whisperer',
      'Review lighthouse',
      'Merge machine',
      'Long-haul finisher',
      'Diff trimmer',
      'Detail hunter',
    ]);
  });

  it('leaves the archetype off when diff statistics are withheld, rather than guessing one', () => {
    const face = cardFace(sourcesOf(linesWithheld(FIXTURES.guardian)), 'x');
    expect(face.role).toBeUndefined();
    expect(face.tagline).toBeUndefined();
  });

  it('leaves "since" off when the joined date is unknown', () => {
    expect(cardFace({ ...sourcesOf(FIXTURES.guardian), joinedAt: null }, 'x').since).toBeUndefined();
  });

  it('shows the first three stats on offer by default', () => {
    expect(CARD_STATS).toBe(3);
    expect(cardFace(sourcesOf(FIXTURES.guardian), 'x').stats).toEqual(
      cardStats(sourcesOf(FIXTURES.guardian)).slice(0, 3),
    );
  });
});

describe('the card stats', () => {
  it('offers six of the reader’s figures, in the card’s order, with the unit split off', () => {
    expect(cardStats(sourcesOf(FIXTURES.guardian))).toEqual([
      { id: 'merged', value: '34', label: 'merge requests' },
      { id: 'reviews', value: '103', label: 'reviews' },
      { id: 'people', value: '22', label: 'people you built with' },
      { id: 'streak', value: '14', unit: 'days', label: 'longest streak' },
      { id: 'haul', value: '23', unit: 'days', label: 'longest haul' },
      { id: 'fastest', value: '48', unit: 'min', label: 'fastest merge' },
    ]);
  });

  it('speaks of one in the singular', () => {
    const stats = cardStats(sourcesOf(FIXTURES.minimum));
    expect(stats.slice(0, 3)).toEqual([
      { id: 'merged', value: '1', label: 'merge request' },
      { id: 'reviews', value: '0', label: 'reviews' },
      { id: 'people', value: '1', label: 'person you built with' },
    ]);
    expect(stats.find(({ id }) => id === 'streak')).toEqual({
      id: 'streak',
      value: '1',
      unit: 'day',
      label: 'longest streak',
    });
  });

  it('writes big figures with separators and long ones in days', () => {
    const stats = cardStats(sourcesOf(FIXTURES.maximum));
    expect(stats[0]).toEqual({ id: 'merged', value: '1,362', label: 'merge requests' });
    expect(stats.find(({ id }) => id === 'fastest')).toMatchObject({ value: '12', unit: 'min' });
  });

  it('shows a merge faster than a minute as under one, never a floored minute', () => {
    const stats = cardStats({ ...sourcesOf(FIXTURES.maximum), fastestMergeHours: 0 });
    expect(stats.find(({ id }) => id === 'fastest')).toMatchObject({ value: '<1', unit: 'min' });
  });

  it('offers no stat the run could not work out, never a zero in its place', () => {
    const stats = cardStats({
      ...sourcesOf(FIXTURES.guardian),
      longestStreak: null,
      longestOpen: null,
      fastestMergeHours: null,
    });
    expect(stats.map(({ id }) => id)).toEqual(['merged', 'reviews', 'people']);
  });
});

describe('the stats the reader picks', () => {
  it('shows the picked stats in the card’s order, whatever order they were picked in', () => {
    const face = cardFace(sourcesOf(FIXTURES.guardian), 'x', ['fastest', 'merged', 'streak']);
    expect(face.stats.map(({ id }) => id)).toEqual(['merged', 'streak', 'fastest']);
  });

  it('shows no stats when none are picked', () => {
    expect(cardFace(sourcesOf(FIXTURES.guardian), 'x', []).stats).toEqual([]);
  });

  it('skips a picked stat this run withheld, rather than showing it as zero', () => {
    const face = cardFace({ ...sourcesOf(FIXTURES.guardian), fastestMergeHours: null }, 'x', ['merged', 'fastest']);
    expect(face.stats.map(({ id }) => id)).toEqual(['merged']);
  });
});
