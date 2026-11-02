import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURES, linesWithheld } from './figureFixtures';
import { shownCopy, spoken } from './frameCopy';
import {
  builderTypes,
  handleSize,
  ringPlaces,
  roadCard,
  STAMP,
  STAMP_WEAR,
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
  const guardian = roadCard(FIXTURES.guardian.figures, 'priya.raman');
  const cells = (card: ReturnType<typeof roadCard>) => card.stats.map(({ value, label }) => [value, label]);

  it('carries the handle and the archetype whose emblem it draws, and no team or role', () => {
    expect(guardian).toMatchObject({ handle: '@priya.raman', archetype: 'guardian', title: 'The Guardian' });
  });

  it('fills a grid of what was merged and reviewed, the peak month, the top project, net lines and the streak', () => {
    expect(cells(guardian)).toEqual([
      ['34', 'merged'],
      ['103', 'reviewed'],
      ['8', 'in March'],
      ['18', 'in top project'],
      ['+871', 'net lines'],
      ['14', 'day streak'],
    ]);
  });

  it('leaves the net lines’ cell out when the run withheld the lines, and the archetype with them', () => {
    const card = roadCard(linesWithheld(FIXTURES.guardian).figures, 'priya.raman');
    expect(cells(card).map(([, label]) => label)).toEqual([
      'merged',
      'reviewed',
      'in March',
      'in top project',
      'day streak',
    ]);
    expect(card.archetype).toBeNull();
    expect(card.title).toBeUndefined();
  });

  it('leaves out a peak, a top project and a streak the year never had, keeping its zeros', () => {
    expect(cells(roadCard({ ...EDGE_CASES.nothingMerged, longestStreak: null }, 'x'))).toEqual([
      ['0', 'merged'],
      ['103', 'reviewed'],
      ['+871', 'net lines'],
    ]);
  });

  it('signs lines removed on the whole', () => {
    expect(cells(roadCard(FIXTURES.refactorer.figures, 'x'))).toContainEqual([
      expect.stringMatching(/^-[\d,]+$/),
      'net lines',
    ]);
  });

  it('sets a long handle smaller, so it clears the stamp', () => {
    expect(handleSize('@priya.raman')).toBe(7.4);
    expect(handleSize('@maximiliana.konstantinopoulou')).toBeCloseTo(4.33, 2);
  });

  it('says the whole card to a screen reader', () => {
    expect(guardian.label).toBe(
      '@priya.raman, The Guardian. 34 merged, 103 reviewed, 8 in March, 18 in top project, +871 net lines, 14 day streak',
    );
  });
});

describe('the six builder types, under the card', () => {
  it('names each with its trait, in the archetypes’ order, marking the reader’s', () => {
    expect(builderTypes('engine').map(({ title, trait, marked }) => [title, trait, marked])).toEqual([
      ['The Guardian', 'Care', false],
      ['The Mentor', 'Influence', false],
      ['The Engine', 'Rhythm', true],
      ['The Pioneer', 'Reach', false],
      ['The Refactorer', 'Judgment', false],
      ['The Artisan', 'Craft', false],
    ]);
  });

  it('marks none when the run withheld the reader’s archetype', () => {
    expect(builderTypes(null).filter(({ marked }) => marked)).toEqual([]);
  });
});

describe('the stamp’s wear', () => {
  const specks = [...STAMP_WEAR.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));

  it('is one-cell specks, the same wherever the card is drawn', () => {
    expect(STAMP_WEAR.replace(/M\d+ \d+h1v1h-1z/g, '')).toBe('');
  });

  it('leaves about a fifth of the stamp’s face bare, inside its rim', () => {
    const centre = STAMP.view / 2;
    for (const { x, y } of specks) expect(Math.hypot(x + 0.5 - centre, y + 0.5 - centre)).toBeLessThan(STAMP.backing);
    const face = Math.PI * STAMP.backing ** 2;
    expect(specks.length / face).toBeGreaterThan(0.15);
    expect(specks.length / face).toBeLessThan(0.25);
  });
});

describe('the stamp’s ring', () => {
  it('runs its letters clockwise from the left, over the top, spread evenly along the ring', () => {
    const places = ringPlaces([6, 6, 6, 6]);
    const centre = STAMP.view / 2;
    expect(places[0]?.x).toBeLessThan(centre);
    expect(places[0]?.turn).toBeCloseTo(-90 + ((3 / STAMP.ring.radius) * 180) / Math.PI, 1);
    expect(places[1]?.y).toBeLessThan(places[0]?.y ?? 0);
    const steps = places.slice(1).map((place, index) => place.turn - (places[index]?.turn ?? 0));
    for (const step of steps)
      expect(step).toBeCloseTo(((STAMP.ring.length / 4 / STAMP.ring.radius) * 180) / Math.PI, 3);
    for (const { x, y } of places) expect(Math.hypot(x - centre, y - centre)).toBeCloseTo(STAMP.ring.radius, 6);
  });
});
