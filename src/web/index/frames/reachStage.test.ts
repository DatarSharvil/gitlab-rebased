import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { type CellTarget, type StageMark, stageCells } from '../stage';
import type { ProjectMerges } from '../storyFigures';
import { FIXTURES } from './figureFixtures';
import { reachStage } from './reachStage';

const ORANGE = [255, 138, 58];
const PURPLE = [138, 107, 255];

const labels = (stage: ReturnType<typeof reachStage>) =>
  (stage.marks?.({ arrive: 1, action: 1, time: 0 }) ?? []).filter(
    (mark): mark is Extract<StageMark, { kind: 'text' }> => mark.kind === 'text',
  );

const reach = (merged: readonly number[]) => {
  const projects: ProjectMerges[] = merged.map((count, index) => ({ name: `p${index}`, merged: count }));
  return reachStage(stageCells(merged.reduce((sum, count) => sum + count, 0)), projects);
};

describe('the Reach stage', () => {
  it('lays a single project out as one island of its merge requests, on the left, the lead block at its heart', () => {
    const stage = reach([9]);
    const cells = placed(stage);
    expect(stage.side).toBe('left');
    expect(cells).toHaveLength(9);
    expect(new Set(cells.map(({ x, y }) => `${x},${y}`)).size).toBe(9);
    const lead = cells[stage.lead as number];
    const meanX = cells.reduce((sum, { x }) => sum + x, 0) / 9;
    const meanY = cells.reduce((sum, { y }) => sum + y, 0) / 9;
    const fromHeart = ({ x, y }: CellTarget) => Math.hypot(x - meanX, y - meanY);
    expect(lead && fromHeart(lead)).toBe(Math.min(...cells.map(fromHeart)));
    expect(cells.every(({ colour }) => colour.every((value, index) => value === ORANGE[index]))).toBe(true);
    expect(labels(stage).map(({ text }) => text)).toEqual(['9']);
  });

  const islandsOf = (cells: readonly CellTarget[]) => {
    const groups = new Map<string, CellTarget[]>();
    for (const cell of cells) {
      const key = cell.colour.join();
      groups.set(key, [...(groups.get(key) ?? []), cell]);
    }
    return [...groups.values()];
  };

  const YEARS: [string, number[]][] = [
    ...Object.entries(FIXTURES).map(([name, { figures }]): [string, number[]] => [
      `the ${name} reader`,
      figures.projectMerges.map(({ merged }) => merged),
    ]),
    ...[1, 2, 5, 13, 30, 60].map((projects): [string, number[]] => [
      `${projects} even projects`,
      Array.from({ length: projects }, () => Math.floor(400 / projects)),
    ]),
    ['60 projects, one of them nearly everything', [341, ...Array.from({ length: 59 }, () => 1)]],
    [
      '60 projects in a long tail',
      Array.from({ length: 60 }, (_, index) => Math.max(1, Math.round(120 / (index + 1)))),
    ],
    ['60 projects of one merge request each', Array.from({ length: 60 }, () => 1)],
    ['one project of 400 merge requests', [400]],
    ['two projects past the cell cap', [3000, 2000]],
  ];

  it.each(YEARS)('fits %s inside the stage, one island per project, apart from each other', (_, merged) => {
    const stage = reach(merged);
    const cells = placed(stage);
    const expected = Math.max(stageCells(merged.reduce((sum, count) => sum + count, 0)).count, merged.length);
    expect(cells).toHaveLength(expected);
    expect(new Set(cells.map(({ x, y }) => `${x},${y}`)).size).toBe(cells.length);
    for (const { x, y } of cells) {
      expect(x).toBeGreaterThanOrEqual(-12);
      expect(x).toBeLessThanOrEqual(12);
      expect(y).toBeGreaterThanOrEqual(-12.5);
      expect(y).toBeLessThanOrEqual(9.4);
    }
    expect(Math.min(...cells.map(({ scale }) => scale))).toBeGreaterThanOrEqual(0.5);
    const islands = islandsOf(cells);
    expect(islands).toHaveLength(merged.length);
    islands.forEach((island, index) => {
      for (const other of islands.slice(index + 1)) {
        for (const a of island) {
          const apart = (b: CellTarget) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= 2 * a.scale - 1e-9;
          expect(other.every(apart)).toBe(true);
        }
      }
    });
    const marks = labels(stage);
    expect(marks.map(({ text }) => text)).toEqual(merged.map((count) => count.toLocaleString('en-US')));
    expect(stage.key?.y).toBeGreaterThan(Math.max(...marks.map(({ y }) => y)));
  });

  it('runs the colours from orange for the largest island to purple for the smallest', () => {
    const cells = placed(reach([20, 10, 5]));
    const colours = new Set(cells.map(({ colour }) => colour.join()));
    expect(colours).toEqual(new Set([ORANGE.join(), [255, 79, 160].join(), PURPLE.join()]));
  });

  it('lands the lead block in the largest island', () => {
    const stage = reach([12, 30, 3].sort((a, b) => b - a));
    const lead = placed(stage)[stage.lead as number];
    expect(lead?.colour).toEqual(ORANGE);
  });

  it('keys the islands, the land and the numbers in plain words', () => {
    expect(reach([30, 12, 3]).key?.lines.map(({ text }) => text)).toEqual([
      'each island is one of your 3 projects',
      'each tile of land is one merge request',
      'the number is its merge requests',
    ]);
    expect(reach([1]).key?.lines.map(({ text }) => text)[0]).toBe('the island is your one project');
  });

  it('describes the islands for readers who cannot see them', () => {
    expect(reach([30, 12, 3]).label).toBe(
      '3 islands in a lake, one for each project you merged into, sized by its merge requests, each tile of land is one merge request',
    );
    expect(reach([1_400]).label).toBe(
      '1 island in a lake, the project you merged into, sized by its merge requests, each tile of land is 4 merge requests',
    );
  });

  it('ripples the open water with waves, never on an island or under its number', () => {
    const stage = reach([30, 12, 3]);
    const cells = placed(stage);
    const waves = (stage.scenery?.({ arrive: 1, action: 1, time: 0 }) ?? []).filter((mark) => mark.kind === 'sprite');
    expect(waves.length).toBeGreaterThan(10);
    for (const wave of waves) {
      for (const cell of cells) {
        expect(Math.abs(wave.x - cell.x) > 1 || wave.y < cell.y - 1 || wave.y > cell.y + 2).toBe(true);
      }
    }
    expect(stage.scenery?.({ arrive: 0, action: 0, time: 0 }).every(({ alpha }) => alpha === 0)).toBe(true);
  });

  it('fades the labels in with the cells', () => {
    expect(
      reach([30, 12])
        .marks?.({ arrive: 0.4, action: 0, time: 0 })
        .every(({ alpha }) => alpha === 0),
    ).toBe(true);
  });
});
