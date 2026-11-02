import { describe, expect, it } from 'vitest';
import { dotsOf, focusAt, SETTLED_MOMENT } from '../../testing/stage';
import type { StageMark, StageMoment } from '../stage';
import { ART } from '../stage';
import { crewStage } from './crewStage';

type Pixels = Extract<StageMark, { kind: 'pixels' }>;

const top = ({ y, pixels }: Pixels) => y + Math.min(...pixels.map((pixel) => pixel.y));

const drawn = (duoReviewedMRs: number, moment: Partial<StageMoment> = {}) => {
  const marks = crewStage({ duoReviewedMRs }).marks?.({ ...SETTLED_MOMENT, ...moment }) ?? [];
  const [tanuki, ...gems] = marks
    .filter((mark): mark is Pixels => mark.kind === 'pixels')
    .sort((a, b) => top(a) - top(b));
  return { tanuki, gems };
};

describe('the crew’s stage', () => {
  it.each([1, 7, 12])('draws one gem for each of %i merge requests Duo reviewed', (reviewed) => {
    expect(drawn(reviewed).gems).toHaveLength(reviewed);
  });

  it('sets the tanuki over the middle of the row of gems', () => {
    const { tanuki, gems } = drawn(7);
    const xs = (marks: Pixels[]) => marks.flatMap(({ pixels }) => pixels.map(({ x }) => x));
    const middle = (values: number[]) => (Math.min(...values) + Math.max(...values) + 1) / 2;

    expect(Math.max(...(tanuki?.pixels.map(({ y }) => y) ?? []))).toBeLessThan(
      Math.min(...gems.flatMap(({ pixels }) => pixels.map(({ y }) => y))),
    );
    expect(Math.abs(middle(xs(tanuki ? [tanuki] : [])) - middle(xs(gems)))).toBeLessThanOrEqual(0.5);
  });

  it('turns the gems from grey to colour one by one as Duo looks them over', () => {
    const colours = (action: number) => drawn(7, { action }).gems.map(({ colour }) => colour.join());
    const [grey] = colours(0);

    expect(new Set(colours(0))).toEqual(new Set([grey]));
    expect(colours(0.5).filter((colour) => colour !== grey)).toHaveLength(3);
    expect(colours(1)).not.toContain(grey);
  });

  it('clears the land for the tanuki above its gems', () => {
    const { up = 0, down = 0 } = crewStage({ duoReviewedMRs: 1 }).clearing ?? {};
    expect(up).toBeGreaterThan(down);
  });

  it('keys one gem to one merge request up to twelve', () => {
    expect(crewStage({ duoReviewedMRs: 12 }).key).toEqual({ lines: ['One gem = one merge request Duo reviewed'] });
  });

  it.each([
    [13, 2, 7],
    [42, 5, 9],
    [240, 20, 12],
    [1000, 100, 10],
    [4321, 500, 9],
  ])('makes each gem stand for a round batch of %i merge requests, keyed', (reviewed, unit, gems) => {
    expect(drawn(reviewed).gems).toHaveLength(gems);
    expect(crewStage({ duoReviewedMRs: reviewed }).key).toEqual({
      lines: [`One gem = ${unit} merge requests Duo reviewed`],
    });
  });
});

describe('the crew’s focus', () => {
  it('rests the lead block on the tanuki, between its ears', () => {
    const stage = crewStage({ duoReviewedMRs: 7 });
    const tanuki = dotsOf((stage.marks?.(SETTLED_MOMENT) ?? []).filter((mark) => mark.kind === 'pixels').slice(0, 1));
    const focus = focusAt(stage);
    const xs = tanuki.map(({ x }) => x);
    const ys = tanuki.map(({ y }) => y);
    expect(focus?.x).toBeCloseTo((Math.min(...xs) + Math.max(...xs)) / 2, 5);
    expect(focus?.y).toBeGreaterThanOrEqual(Math.min(...ys) - ART);
    expect(focus?.y).toBeLessThan((Math.min(...ys) + Math.max(...ys)) / 2);
  });
});
