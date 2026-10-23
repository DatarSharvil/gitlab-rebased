import { describe, expect, it } from 'vitest';
import { ARCHETYPE_KEYS } from '../archetype';
import { SHIMMER_DONE, SHIMMER_START } from '../imprint';
import { CARD_INK, css, INK } from '../palette';
import { stageCells } from '../stage';
import {
  CARD_LOOKS,
  CARD_PITCH,
  CARD_SQUARE,
  type CardText,
  cardArt,
  cardFont,
  cardPaint,
  cardSheen,
  composeCard,
  type Measure,
  TANUKI_VIEW,
} from './cardScene';
import { FIXTURES, linesWithheld } from './figureFixtures';
import { type CardFace, type CardStat, cardFace, cardStats } from './yourCardFrame';

const measure: Measure = (text, font, spacing) => {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1]);
  return text.length * (size * 0.6 + spacing);
};

const STATS: CardStat[] = [
  { id: 'merged', value: '212', label: 'merge requests' },
  { id: 'reviews', value: '96', label: 'reviews' },
  { id: 'people', value: '64', label: 'people you built with' },
  { id: 'streak', value: '9', unit: 'days', label: 'longest streak' },
  { id: 'haul', value: '214', unit: 'days', label: 'longest haul' },
  { id: 'fastest', value: '14', unit: 'min', label: 'fastest merge' },
];

const face = (count: number, extra: Partial<CardFace> = {}): CardFace => ({
  handle: '@aoife',
  role: 'The Pioneer',
  tagline: 'Long-haul finisher',
  since: 'since Mar 2019',
  stats: STATS.slice(0, count),
  ...extra,
});

const compose = (card: CardFace) => composeCard(card, CARD_LOOKS.pioneer, '2026', measure);

const textOf = (texts: CardText[], text: string) => {
  const found = texts.find((each) => each.text === text);
  if (!found) throw new Error(`no ${text} on the card`);
  return found;
};

describe('the composed card', () => {
  it('is 980 wide, with the art at 900 square inside a 40 margin, the tanuki in its top right corner', () => {
    const { width, art, tanuki } = compose(face(3));
    expect(width).toBe(980);
    expect(art).toEqual({ x: 40, y: 40, size: 900 });
    expect(tanuki.x).toBeGreaterThan(art.x + art.size / 2);
    expect(tanuki.x + tanuki.width).toBeLessThanOrEqual(art.x + art.size);
    expect(tanuki.y).toBeGreaterThanOrEqual(art.y);
    expect(tanuki.y + tanuki.height).toBeLessThan(art.y + art.size / 2);
    expect(tanuki.width / tanuki.height).toBeCloseTo(TANUKI_VIEW.width / TANUKI_VIEW.height);
  });

  it('labels the art with the year on the archetype’s label colours, in its bottom left corner', () => {
    const { art, texts, labelGround } = compose(face(3));
    const label = textOf(texts, 'rebased 2026');
    expect(label).toMatchObject({ colour: CARD_LOOKS.pioneer.label, baseline: 'middle' });
    expect(labelGround.colour).toBe(CARD_LOOKS.pioneer.labelGround);
    expect(labelGround.x).toBeGreaterThan(art.x);
    expect(labelGround.x).toBeLessThan(label.x);
    expect(label.x + measure(label.text, cardFont(label), label.spacing)).toBeLessThan(
      labelGround.x + labelGround.width,
    );
    expect(label.y).toBeGreaterThan(labelGround.y);
    expect(label.y).toBeLessThan(labelGround.y + labelGround.height);
    expect(labelGround.y + labelGround.height).toBeLessThan(art.y + art.size);
    expect(labelGround.y).toBeGreaterThan(art.y + art.size / 2);
  });

  it('grows a stat row for every three stats, for each count the picker allows', () => {
    const [none, one, two, three, four, five, six] = [0, 1, 2, 3, 4, 5, 6].map((count) => compose(face(count)).height);
    expect(new Set([one, two, three]).size).toBe(1);
    expect(new Set([four, five, six]).size).toBe(1);
    expect(none).toBeLessThan(one ?? 0);
    expect(three).toBeLessThan(four ?? 0);
  });

  it('lays the stats out three to a row, the value over its label', () => {
    const { texts } = compose(face(6));
    const [merged, reviews, people, streak] = ['212', '96', '64', '9'].map((text) => textOf(texts, text));
    const label = textOf(texts, 'merge requests');
    expect(merged?.x).toBe(40);
    expect(new Set([merged?.y, reviews?.y, people?.y]).size).toBe(1);
    expect(merged?.x).toBeLessThan(reviews?.x ?? 0);
    expect(reviews?.x).toBeLessThan(people?.x ?? 0);
    expect(streak?.x).toBe(merged?.x);
    expect(streak?.y).toBeGreaterThan(label.y);
    expect(label).toMatchObject({ x: merged?.x });
    expect(label.y).toBeGreaterThan(merged?.y ?? 0);
    expect(label.size).toBeLessThan(merged?.size ?? 0);
    expect(textOf(texts, 'SINCE MAR 2019').y).toBeGreaterThan(streak?.y ?? 0);
  });

  it('sets a unit small, straight after its value', () => {
    const haul = compose(face(6)).stats[4];
    if (!haul?.unit) throw new Error('the haul has no unit');
    expect(haul.value.text).toBe('214');
    expect(haul.unit.x).toBe(haul.value.x + measure('214', cardFont(haul.value), 0));
    expect(haul.unit.y).toBe(haul.value.y);
    expect(haul.unit.size).toBeLessThan(haul.value.size);
  });

  it('shows only the stats the card shows', () => {
    const card = compose(face(2));
    expect(card.texts.map(({ text }) => text)).not.toContain('64');
    expect(card.texts.map(({ text }) => text)).not.toContain('people you built with');
  });

  it('carries the handle beside the avatar, then the archetype and, on the right, its tagline', () => {
    const { texts, avatar } = compose(face(3));
    const handle = textOf(texts, '@aoife');
    const role = textOf(texts, 'THE PIONEER');
    expect(avatar.x).toBe(40);
    expect(handle.x).toBeGreaterThan(avatar.x + avatar.size);
    expect(role).toMatchObject({ x: 40, colour: CARD_LOOKS.pioneer.accent });
    expect(role.y).toBeGreaterThan(handle.y);
    expect(textOf(texts, '★ LONG-HAUL FINISHER')).toMatchObject({ x: 940, y: role.y, align: 'right' });
  });

  it('closes up, labelled in light ink, where the archetype was withheld and there is no joined date', () => {
    const none = { role: undefined, tagline: undefined, since: undefined };
    const { look } = cardArt(linesWithheld(FIXTURES.maximum).figures, 50);
    const full = compose(face(3));
    const bare = composeCard(face(3, none), look, '2026', measure);
    expect(bare.texts.map(({ text }) => text)).toEqual(['rebased 2026', '@aoife', ...threeStats()]);
    expect(textOf(bare.texts, 'rebased 2026').colour).toBe(css(INK));
    expect(bare.labelGround.colour).toBe('rgba(21,20,27,0.72)');
    expect(textOf(bare.texts, '212').y).toBeLessThan(textOf(full.texts, '212').y);
    expect(bare.height).toBeLessThan(full.height);
    expect(compose(face(0, none)).height).toBeLessThan(bare.height);
  });

  it('steps a long handle down until it fits', () => {
    const handle = '@aoife.byrne-ni-mhurchu.frontend-foundations';
    const drawn = textOf(compose(face(3, { handle })).texts, handle);
    expect(drawn.size).toBeLessThan(54);
    expect(measure(handle, `500 ${drawn.size}px sans`, 0)).toBeLessThanOrEqual(846);
  });

  it('fits every fixture’s card in its columns', () => {
    for (const fixture of Object.values(FIXTURES)) {
      const shown = { ...cardFace(fixture.figures, fixture.subject.username), stats: cardStats(fixture.figures) };
      const card = compose(shown);
      expect(card.stats).toHaveLength(shown.stats.length);
      for (const { value, unit, label } of card.stats) {
        const end = unit
          ? unit.x + measure(unit.text, `400 ${unit.size}px sans`, 0)
          : value.x + measure(value.text, `500 ${value.size}px sans`, 0);
        expect(end - value.x).toBeLessThanOrEqual(280);
        expect(measure(label.text, `400 ${label.size}px sans`, 0)).toBeLessThanOrEqual(280);
      }
      for (const text of card.texts) {
        const width = measure(text.text, `${text.weight} ${text.size}px x`, text.spacing);
        const [left, right] = text.align === 'right' ? [text.x - width, text.x] : [text.x, text.x + width];
        expect(left).toBeGreaterThanOrEqual(40);
        expect(right).toBeLessThanOrEqual(940);
      }
    }
  });
});

describe('the card art', () => {
  it('draws one square per cell of the reader’s imprint, 31px apart about the card’s centre', () => {
    const { cells } = cardArt(FIXTURES.pioneer.figures, stageCells(FIXTURES.pioneer.figures.totalMergedMRs).count);
    expect(cells).toHaveLength(stageCells(FIXTURES.pioneer.figures.totalMergedMRs).count);
    expect(cells.every(({ x, y }) => (x - 450) % CARD_PITCH === 0 && (y - 450) % CARD_PITCH === 0)).toBe(true);
    expect(cells.every(({ x, y }) => Math.abs(x - 450) <= 13 * 31 && Math.abs(y - 450) <= 13 * 31)).toBe(true);
  });

  it('draws the symbol at full size and the month ring at .62 of it', () => {
    const { cells } = cardArt(FIXTURES.guardian.figures, 120);
    const sizes = new Set(cells.map(({ size }) => size));
    expect([...sizes].sort()).toEqual([CARD_SQUARE * 0.62, CARD_SQUARE].sort());
  });

  it('fits every fixture, a single square to the 400-cell cap', () => {
    expect(cardArt(FIXTURES.minimum.figures, 1).cells).toHaveLength(1);
    expect(cardArt(FIXTURES.maximum.figures, 400).cells).toHaveLength(400);
    expect(cardArt(FIXTURES.guardian.figures, 0).cells).toEqual([]);
  });

  it('wears the archetype’s look: its material, accent, ink and label', () => {
    for (const key of ARCHETYPE_KEYS) expect(CARD_LOOKS[key].material).toBe(key);
    expect(cardArt(FIXTURES.pioneer.figures, 10).look).toBe(CARD_LOOKS.pioneer);
    expect(CARD_LOOKS.refactorer).toMatchObject({ accent: '#d8f55a', ink: css(INK) });
    expect(CARD_LOOKS.guardian).toMatchObject({ accent: '#9fb6d6', ink: css(CARD_INK) });
  });

  it('falls back to a neutral look when diff statistics are withheld and there is no archetype', () => {
    const art = cardArt(linesWithheld(FIXTURES.guardian).figures, 50);
    expect(art.look.material).toBeNull();
    expect(art.cells).toHaveLength(50);
    expect(art.cells.every(({ size }) => size === CARD_SQUARE * 0.62)).toBe(true);
  });

  it('says what the card shows, with the square count in words', () => {
    expect(cardArt(FIXTURES.pioneer.figures, 1).label).toBe('Your imprint card: The Pioneer’s rocket, in 1 square');
    expect(cardArt(linesWithheld(FIXTURES.guardian).figures, 212).label).toBe(
      'Your imprint card: a ring of your twelve months, in 212 squares',
    );
    expect(cardArt(FIXTURES.guardian.figures, 0).label).toBe('Your imprint card, with no merged work on it yet');
  });
});

describe('the card shimmer', () => {
  const { cells, look } = cardArt(FIXTURES.pioneer.figures, 200);

  it('paints every cell in the look’s ink once the shimmer has passed', () => {
    const painted = cardPaint(cells, look, undefined);
    expect(painted).toHaveLength(200);
    expect(painted.every(({ colour }) => colour === look.ink)).toBe(true);
  });

  it('reveals the imprint along the shimmer, hiding the cells it has not reached', () => {
    expect(cardPaint(cells, look, SHIMMER_START)).toEqual([]);
    const half = cardPaint(cells, look, 0.5);
    expect(half.length).toBeGreaterThan(0);
    expect(half.length).toBeLessThan(200);
  });

  it('stretches and lights the cells under the wave, each with a small core', () => {
    const painted = cardPaint(cells, look, 0.5);
    const lit = painted.filter(({ height }) => height > CARD_SQUARE);
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.every(({ width, colour }) => width < CARD_SQUARE && colour !== look.ink)).toBe(true);
    expect(painted.filter(({ width }) => width === 4)).toHaveLength(lit.length);
  });

  it('sweeps a white sheen across with the wave, faded at both ends', () => {
    const peak = (wave: number) => cardSheen(wave).stops[1]?.[1];
    expect(peak(SHIMMER_START)).toBe('rgba(255,255,255,0)');
    expect(peak(0.5)).toBe('rgba(255,255,255,0.45)');
    expect(peak(SHIMMER_DONE)).toBe('rgba(255,255,255,0)');
  });
});

function threeStats() {
  return STATS.slice(0, 3).flatMap(({ value, label }) => [value, label]);
}
