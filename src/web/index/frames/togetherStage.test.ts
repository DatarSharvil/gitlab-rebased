import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { WHITE } from '../palette';
import { type FrameStage, type StageMark, type StageMoment, stageCells } from '../stage';
import { FIXTURES } from './figureFixtures';
import { togetherStage } from './togetherStage';

const people = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ username: `person${index}`, exchanges: 40 - index }));

const marksOf = (stage: FrameStage, at: Partial<StageMoment> = {}) =>
  stage.marks?.({ arrive: 1, action: 1, time: 0, ...at }) ?? [];

type Disc = Extract<StageMark, { kind: 'sprite' }>;
type Text = Extract<StageMark, { text: string }>;

const discs = (marks: readonly StageMark[]) =>
  marks.filter((mark): mark is Disc => mark.kind === 'sprite' && mark.sprite === 'person' && mark.alpha > 0.01);
type Heart = Extract<StageMark, { kind: 'heart' }>;
const hearts = (marks: readonly StageMark[]) =>
  marks.filter((mark): mark is Heart => mark.kind === 'heart' && mark.alpha > 0.01);
const texts = (marks: readonly StageMark[]) => marks.filter((mark): mark is Text => mark.kind === 'text');

describe('the together stage', () => {
  it('sits left of the copy and gathers every cell into the lead block at the centre', () => {
    const stage = togetherStage(stageCells(39), people(9));
    const cells = placed(stage);
    expect(stage.side).toBe('left');
    expect(stage.lead).toBe(0);
    expect(cells).toHaveLength(39);
    expect(cells[0]).toEqual({ x: 0, y: 0, scale: 1.45, alpha: 1, colour: WHITE });
    expect(cells.slice(1).every(({ x, y, alpha }) => x === 0 && y === 0 && alpha === 0)).toBe(true);
  });

  it('holds only the lead block for a year with nothing merged', () => {
    expect(placed(togetherStage(stageCells(0), people(9)))).toEqual([]);
  });

  it('puts the people on three orbits, three to a ring, the most exchanges on the innermost', () => {
    const marks = marksOf(togetherStage(stageCells(39), people(9)));
    const radii = discs(marks).map(({ x, y }) => Number(Math.hypot(x, y).toFixed(1)));
    expect(radii).toEqual([4.6, 4.6, 4.6, 8, 8, 8, 11.2, 11.2, 11.2]);
    expect(marks.flatMap((mark) => (mark.kind === 'ring' ? [mark.radius] : []))).toEqual([4.6, 8, 11.2]);
  });

  it('draws one figure per person, and none when public work names no one', () => {
    expect(discs(marksOf(togetherStage(stageCells(1), FIXTURES.minimum.figures.topCollaborators)))).toHaveLength(1);
    expect(discs(marksOf(togetherStage(stageCells(21), [])))).toEqual([]);
  });

  it('labels the lead block "you" and each person by name once the cells have gathered', () => {
    const stage = togetherStage(stageCells(39), people(3));
    expect(texts(marksOf(stage, { arrive: 0.4 })).filter(({ alpha }) => alpha > 0)).toEqual([]);
    expect(texts(marksOf(stage)).map(({ text }) => text)).toEqual(['person0', 'person1', 'person2', 'you']);
  });

  it('draws no orbits when no one is on them, still labelling the lead block', () => {
    const marks = marksOf(togetherStage(stageCells(21), []));
    expect(marks.map((mark) => (mark.kind === 'text' ? mark.text : mark.kind))).toEqual(['you']);
  });

  it('names a person with their exchanges, larger, while hovered, and offers no one before the names show', () => {
    const stage = togetherStage(stageCells(39), people(9));
    const [first] = discs(marksOf(stage));
    const hovered = marksOf(stage, { hovered: 0 });
    expect(texts(hovered).find(({ weight }) => weight === 500)).toMatchObject({
      text: 'person0',
      beside: { suffix: '  40 exchanges' },
    });
    expect(discs(hovered)[0]?.size).toBeCloseTo((first?.size ?? 0) * 1.3);
    expect(first?.hover).toBe(0);
    expect(discs(marksOf(stage, { arrive: 0.6 })).some((disc) => disc.hover !== undefined)).toBe(false);
  });

  it('floats a heart above each person once they have arrived, the biggest on the innermost orbit', () => {
    const stage = togetherStage(stageCells(39), people(9));
    const settled = marksOf(stage);
    const above = hearts(settled);
    expect(above).toHaveLength(9);
    discs(settled).forEach((disc, index) => {
      expect(above[index]?.x).toBe(disc.x);
      expect(above[index]?.y).toBeLessThan(disc.y);
    });
    expect(above.map(({ size }) => Number(size.toFixed(2)))).toEqual([
      0.95, 0.95, 0.95, 0.75, 0.75, 0.75, 0.6, 0.6, 0.6,
    ]);
    expect(hearts(marksOf(stage, { arrive: 0.5 }))).toEqual([]);
    expect(hearts(marksOf(togetherStage(stageCells(21), [])))).toEqual([]);
  });

  it('burns a campfire beside you, behind the lead block, that flickers and holds still under reduced motion', () => {
    const fireAt = (time: number, arrive = 1) =>
      togetherStage(stageCells(39), people(9)).scenery?.({ arrive, action: 1, time });
    expect(fireAt(0)).toMatchObject([{ kind: 'sprite', sprite: 'fire', alpha: 1 }]);
    expect(fireAt(0.2)?.[0]).toMatchObject({ sprite: 'flicker' });
    expect(fireAt(0, 0)?.[0]?.alpha).toBe(0);
    expect(togetherStage(stageCells(21), []).scenery).toBeDefined();
  });

  it('keys the square as the reader’s gathered work and a figure as a person', () => {
    expect(togetherStage(stageCells(39), people(9)).key?.lines).toEqual([
      { text: 'your squares gather into one: you', swatch: { colour: WHITE, shape: 'square' } },
      { text: 'each figure is someone you built with most', swatch: { colour: [169, 155, 240], shape: 'person' } },
      { text: 'the closer the orbit, the more you traded, the bigger the heart' },
    ]);
    expect(togetherStage(stageCells(21), []).key?.lines).toEqual([
      { text: 'your squares gather into one: you', swatch: { colour: WHITE, shape: 'square' } },
    ]);
  });

  it('describes the orbit for readers who cannot see it', () => {
    expect(togetherStage(stageCells(39), people(9)).label).toBe(
      'Your work gathered into one block, circled by the 9 people you traded with most, the closest on the inner orbit',
    );
    expect(togetherStage(stageCells(1), people(1)).label).toBe(
      'Your work gathered into one block, circled by the 1 person you traded with most',
    );
    expect(togetherStage(stageCells(21), []).label).toBe(
      'Your work gathered into one block, with no one named from public work around it',
    );
  });
});
