import { describe, expect, it } from 'vitest';
import { type CardText, cardFont, composeCard, type Measure } from './cardComposition';
import { FIXTURES } from './figureFixtures';
import { type CardFace, type CardStat, cardFace, cardStats } from './yourCardFrame';
import { CARD_LOOKS } from './yourCardStage';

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

  it('closes up where the card has no archetype or no joined date', () => {
    const none = { role: undefined, tagline: undefined, since: undefined };
    const full = compose(face(3));
    const bare = compose(face(3, none));
    expect(bare.texts.map(({ text }) => text)).toEqual(['rebased 2026', '@aoife', ...threeStats()]);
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
      const sources = { ...fixture.figures, capabilities: fixture.capabilities };
      const shown = { ...cardFace(sources, fixture.subject.username), stats: cardStats(sources) };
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

function threeStats() {
  return STATS.slice(0, 3).flatMap(({ value, label }) => [value, label]);
}
