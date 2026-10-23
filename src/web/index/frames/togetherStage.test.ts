import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { WHITE } from '../palette';
import { type FrameStage, type StageMark, type StageMoment, stageCells, stageGeometry, stageView } from '../stage';
import { FIXTURES } from './figureFixtures';
import { togetherStage } from './togetherStage';

const people = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ username: `person${index}`, exchanges: 40 - index }));

const wide = stageGeometry(1440, 900);
const VIEW = stageView(wide, 1440, wide.left, 'left');

const moment = (overrides: Partial<StageMoment> = {}): StageMoment => ({
  arrive: 1,
  action: 1,
  time: 0,
  mobile: false,
  view: VIEW,
  ...overrides,
});

const marksOf = (stage: FrameStage, at: Partial<StageMoment> = {}) => stage.marks?.(moment(at)) ?? [];

type Shape = Extract<StageMark, { size: number }>;
type Text = Extract<StageMark, { text: string }>;

const discs = (marks: readonly StageMark[]) =>
  marks.filter((mark): mark is Shape => mark.kind === 'circle' && mark.alpha > 0.01);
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
    const radii = discs(marksOf(togetherStage(stageCells(39), people(9)))).map(({ x, y }) =>
      Number(Math.hypot(x, y).toFixed(1)),
    );
    expect(radii).toEqual([4.6, 4.6, 4.6, 8, 8, 8, 11.2, 11.2, 11.2]);
  });

  it('draws one circle per person, and none when public work names no one', () => {
    expect(discs(marksOf(togetherStage(stageCells(1), FIXTURES.minimum.figures.topCollaborators)))).toHaveLength(1);
    expect(discs(marksOf(togetherStage(stageCells(21), [])))).toEqual([]);
  });

  it('labels the lead block "you" and each person by name once the cells have gathered', () => {
    const stage = togetherStage(stageCells(39), people(3));
    expect(texts(marksOf(stage, { arrive: 0.4 })).filter(({ alpha }) => alpha > 0)).toEqual([]);
    expect(texts(marksOf(stage)).map(({ text }) => text)).toEqual(['person0', 'person1', 'person2', 'you']);
  });

  it('keeps every name inside the room beside the copy, even the longest, on any screen', () => {
    const { topCollaborators } = FIXTURES.maximum.figures;
    const stage = togetherStage(stageCells(1_362), topCollaborators);
    for (const [width, height] of [
      [1440, 900],
      [1024, 700],
      [390, 844],
    ] as const) {
      const geometry = stageGeometry(width, height);
      const view = stageView(geometry, width, geometry.left, 'left');
      for (const time of [0, 7, 19]) {
        for (const label of texts(stage.marks?.(moment({ view, time, mobile: geometry.mobile })) ?? [])) {
          const span = (label.text.length * label.px * 0.6) / view.unit;
          const start =
            label.align === 'right' ? label.x - span : label.align === 'center' ? label.x - span / 2 : label.x;
          expect(start).toBeGreaterThanOrEqual(view.left - 1e-9);
          expect(start + span).toBeLessThanOrEqual(view.right + 1e-9);
          expect(label.text.length).toBeGreaterThan(2);
        }
      }
    }
  });

  it('sets each name on the side away from the lead block, shortening it rather than crossing the orbit', () => {
    const narrow = stageGeometry(390, 844);
    const view = stageView(narrow, 390, narrow.left, 'left');
    const marks = togetherStage(stageCells(1_362), FIXTURES.maximum.figures.topCollaborators).marks?.(
      moment({ view, mobile: true }),
    );
    const circles = discs(marks ?? []);
    const names = texts(marks ?? []).slice(0, circles.length);
    names.forEach((name, index) => {
      expect(name.align).toBe((circles[index]?.x ?? 0) >= 0 ? 'left' : 'right');
    });
    expect(names.some(({ text }) => text.endsWith('…'))).toBe(true);
  });

  it('draws no orbits when no one is on them, still labelling the lead block', () => {
    const marks = marksOf(togetherStage(stageCells(21), []));
    expect(marks.map((mark) => (mark.kind === 'text' ? mark.text : mark.kind))).toEqual(['you']);
  });

  it('names a person with their exchanges, larger, while a mouse or pen rests on them', () => {
    const stage = togetherStage(stageCells(39), people(9));
    const [first] = discs(marksOf(stage));
    const pointer = { x: first?.x ?? 0, y: first?.y ?? 0 };
    const hovered = marksOf(stage, { view: { ...VIEW, pointer } });
    expect(texts(hovered).find(({ weight }) => weight === 500)?.text).toBe('person0  40 exchanges');
    expect(discs(hovered)[0]?.size).toBeCloseTo((first?.size ?? 0) * 1.3);
    const early = marksOf(stage, { arrive: 0.6, view: { ...VIEW, pointer } });
    expect(texts(early).some(({ weight }) => weight === 500)).toBe(false);
  });

  it('keys the square as the reader’s gathered work and a circle as a person', () => {
    expect(togetherStage(stageCells(39), people(9)).key?.lines).toEqual([
      { text: 'your squares gather into one: you', swatch: { colour: WHITE, shape: 'square' } },
      { text: 'each circle is someone you built with most', swatch: { colour: [169, 155, 240], shape: 'circle' } },
      { text: 'the closer the orbit, the more you traded' },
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
