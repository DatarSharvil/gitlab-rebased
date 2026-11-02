import { describe, expect, it } from 'vitest';
import { contrast, screened } from '../testing/contrast';
import { BACKDROP_INKS, backdropOf, DARKEST_INKS } from './backdrop';
import { FIXTURE_YEAR, FIXTURES } from './frames/figureFixtures';
import { BG, INK, MUTED_INK, TANUKI_ORANGE } from './palette';
import { artScaleAtMost, type FrameStage } from './stage';
import { storyFrames } from './storyFrames';
import { worldOf } from './world';

const STAGES = storyFrames(FIXTURES.guardian.figures, {
  reader: FIXTURES.guardian.subject,
  gitlabYear: FIXTURE_YEAR,
}).map(({ stage }) => stage);

describe('the backdrop', () => {
  it.each([1280, 390])('lays the same land at %ipx for the same story, every time', (width) => {
    const land = backdropOf(STAGES, width);
    expect(land?.cells.some((ink) => ink > 0)).toBe(true);
    expect(backdropOf(STAGES, width)).toEqual(land);
  });

  describe('beside a room, at the room’s row', () => {
    const room = (asked: Partial<FrameStage>): FrameStage[] => [
      STAGES[0] as FrameStage,
      { label: 'a room', side: 'right', road: 5, ...asked },
      { label: 'the next room', side: 'left', road: 5 },
    ];
    const around = (stages: FrameStage[], reach: { across: number; up: number; down: number }) => {
      const land = backdropOf(stages, 1280);
      const spot = worldOf(stages, 1280).rooms[1];
      if (!land || !spot) return [];
      const inks: number[] = [];
      for (let y = spot.row - reach.up; y <= spot.row + reach.down; y++) {
        for (let x = spot.column - reach.across; x <= spot.column + reach.across; x++) {
          const off =
            ((x - spot.column) / reach.across) ** 2 + ((y - spot.row) / (y < spot.row ? reach.up : reach.down)) ** 2;
          if (off <= 1) inks.push(land.cells[y * land.columns + x] ?? 0);
        }
      }
      return inks;
    };
    const reach = { across: 12, up: 10, down: 4 };

    it('clears the land for the room’s art as far as it asks, in the art’s units at their largest for the width', () => {
      const cells = artScaleAtMost(1280) / worldOf(STAGES, 1280).cell;
      const asked = { across: reach.across / cells, up: reach.up / cells, down: reach.down / cells };
      expect(around(room({}), reach).some((ink) => ink > 0)).toBe(true);
      expect(around(room({ clearing: asked }), reach).filter((ink) => ink > 0)).toEqual([]);
    });

    it('lays the ground the room’s place asks for', () => {
      const wide = { across: 30, up: 30, down: 30 };
      expect(around(room({ ground: 'field' }), wide)).not.toEqual(around(room({ ground: 'rock' }), wide));
    });
  });

  it('lays a new land for a new column count or across the md breakpoint, and the same within a column', () => {
    const land = (width: number) => backdropOf(STAGES, width);
    expect(land(1283)).toEqual(land(1280));
    expect(land(1286)?.columns).toBe(215);
    expect(land(1286)?.cells).not.toEqual(land(1280)?.cells);
    expect(land(768)?.columns).toBe(128);
    expect(land(767)?.columns).toBe(154);
  });

  it.each([
    { width: 1280, height: 720, cell: 6, top: -360, bottom: 47, half: true },
    { width: 390, height: 844, cell: 5, top: -574, bottom: -152, half: false },
  ])(
    'leaves only its darkest inks where the copy stands over it at $width×$height, as each room lands',
    ({ width, cell, top, bottom, half }) => {
      const land = backdropOf(STAGES, width);
      const { rooms, columns } = worldOf(STAGES, width);
      const lit = new Set<number>();
      for (const room of rooms) {
        if (!room || !land) continue;
        const [from, to] = !half ? [0, columns] : room.side === 'right' ? [0, columns / 2] : [columns / 2, columns];
        for (let y = Math.max(0, room.row + Math.floor(top / cell)); y <= room.row + Math.ceil(bottom / cell); y++) {
          for (let x = Math.ceil(from); x < to; x++) {
            const ink = land.cells[y * land.columns + x] ?? 0;
            if (ink && !DARKEST_INKS.has(ink)) lit.add(ink);
          }
        }
      }
      expect([...lit]).toEqual([]);
    },
  );

  it('keeps the copy’s ink, muted ink and orange at AA contrast over its darkest inks, screened on the story’s background', () => {
    const under = [...DARKEST_INKS].map((ink) => BACKDROP_INKS[ink]).filter((ink) => ink !== undefined);
    expect(under).toHaveLength(DARKEST_INKS.size);
    for (const ground of under) {
      for (const text of [INK, MUTED_INK, TANUKI_ORANGE]) {
        expect(contrast(screened(text, ground), screened(BG, ground))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
