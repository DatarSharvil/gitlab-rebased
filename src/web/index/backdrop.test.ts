import { describe, expect, it } from 'vitest';
import { contrast, screened } from '../testing/contrast';
import { BACKDROP_INKS, backdropOf, DARKEST_INKS, TUFT_INKS, TUFT_SHAPES, type Tuft } from './backdrop';
import { FIXTURE_YEAR, FIXTURES } from './frames/figureFixtures';
import { BG, INK, MUTED_INK, type Rgb, TANUKI_ORANGE } from './palette';
import { SKY_TOP, skyOf } from './sky';
import { artScaleAtMost, type FrameStage, stageGeometry } from './stage';
import { stageMotion } from './stageTween';
import { storyFrames } from './storyFrames';
import { pinnedStage } from './timeline';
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
    const cells = artScaleAtMost(1280) / worldOf(STAGES, 1280).cell;
    const asked = { up: 10 / cells, down: 4 / cells };
    const block = (side: 'left' | 'right') => {
      const stages = room({ clearing: asked, side });
      const land = backdropOf(stages, 1280);
      const world = worldOf(stages, 1280);
      const spot = world.rooms[1];
      if (!land || !spot) throw new Error('the room is not on the road');
      const inkAt = (x: number, y: number) => land.cells[y * land.columns + x] ?? 0;
      const across = (y: number) => {
        const road = world.roadX(y);
        return side === 'right'
          ? Array.from({ length: land.columns - road - 6 }, (_, at) => inkAt(road + 6 + at, y))
          : Array.from({ length: road - 6 }, (_, at) => inkAt(at, y));
      };
      return { spot, across };
    };

    it.each(['right', 'left'] as const)(
      'clears a block of land from the road to the screen’s %s edge, over the rows the room asks for',
      (side) => {
        const { spot, across } = block(side);
        for (let y = Math.ceil(spot.row - 10); y <= Math.floor(spot.row + 4); y++) {
          expect(across(y).filter((ink) => ink > 0)).toEqual([]);
        }
        expect(across(Math.floor(spot.row - 16)).some((ink) => ink > 0)).toBe(true);
        expect(across(Math.ceil(spot.row + 10)).some((ink) => ink > 0)).toBe(true);
      },
    );

    it('dithers the block’s top and bottom edges into the land', () => {
      const { spot, across } = block('right');
      for (const y of [Math.floor(spot.row - 10) - 1, Math.ceil(spot.row + 4) + 1]) {
        const row = across(y);
        const bare = row.filter((ink) => ink === 0).length / row.length;
        expect(bare).toBeGreaterThan(0.2);
        expect(bare).toBeLessThan(0.9);
      }
    });

    it('leaves the land whole beside a room that asks for no clearing', () => {
      expect(around(room({}), { across: 12, up: 10, down: 4 }).some((ink) => ink > 0)).toBe(true);
    });

    it('lays the ground the room’s place asks for', () => {
      const wide = { across: 30, up: 30, down: 30 };
      expect(around(room({ ground: 'field' }), wide)).not.toEqual(around(room({ ground: 'rock' }), wide));
    });
  });

  describe('its # tufts', () => {
    const footprint = ({ x, y, shape }: Tuft, cell: number, grow = 0) => {
      const rects = TUFT_SHAPES[shape] ?? [];
      const [left, top] = [Math.min(...rects.map(([dx]) => dx)), Math.min(...rects.map(([, dy]) => dy))];
      const right = Math.max(...rects.map(([dx, , w]) => dx + w));
      const bottom = Math.max(...rects.map(([, dy, , h]) => dy + h));
      const cells: [number, number][] = [];
      for (let row = Math.floor(y + top / cell) - grow; row <= Math.ceil(y + bottom / cell) + grow; row++) {
        for (let column = Math.floor(x + left / cell) - grow; column <= Math.ceil(x + right / cell) + grow; column++) {
          cells.push([column, row]);
        }
      }
      return cells;
    };

    it.each([1280, 390])('scatters them over the land at %ipx, the same every time', (width) => {
      const land = backdropOf(STAGES, width);
      expect(land?.tufts.length).toBeGreaterThan(10);
      expect(backdropOf(STAGES, width)?.tufts).toEqual(land?.tufts);
    });

    it.each([1280, 1440, 390])('sets each on the land at %ipx, never on the road or in a clearing', (width) => {
      const land = backdropOf(STAGES, width);
      if (!land) throw new Error('no land');
      const bare = land.tufts.flatMap((tuft) =>
        footprint(tuft, land.cell, 1).filter(([x, y]) => !land.cells[y * land.columns + x]),
      );
      expect(bare).toEqual([]);
    });

    it.each([1024, 1280, 1440, 1920])('keeps them out of the copy’s half at %ipx, from row to row', (width) => {
      const land = backdropOf(STAGES, width);
      const { rooms, columns } = worldOf(STAGES, width);
      if (!land) throw new Error('no land');
      const placed = rooms.filter((room) => room !== undefined);
      const last = placed.at(-1)?.row ?? 0;
      const underCopy = land.tufts.filter((tuft) =>
        footprint(tuft, land.cell).some(([x, y]) => {
          const room = placed.find((each) => y < each.row + 30) ?? placed.at(-1);
          if (!room || y >= last + 30) return true;
          return room.side === 'right' ? x < columns / 2 : x >= columns / 2;
        }),
      );
      expect(underCopy).toEqual([]);
    });

    it.each([1280, 390])('keeps them off the rows just under each room, where its key is written, at %ipx', (width) => {
      const land = backdropOf(STAGES, width);
      const { rooms } = worldOf(STAGES, width);
      if (!land) throw new Error('no land');
      const underRooms = land.tufts.filter((tuft) =>
        footprint(tuft, land.cell).some(([, y]) => rooms.some((room) => room && y >= room.row && y <= room.row + 20)),
      );
      expect(underRooms).toEqual([]);
    });

    it('draws them in quiet inks that keep the copy at AA, screened on the story’s background', () => {
      for (const ground of TUFT_INKS) {
        for (const text of [INK, MUTED_INK, TANUKI_ORANGE]) {
          expect(contrast(screened(text, ground), screened(BG, ground))).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(ground, BG)).toBeGreaterThan(1.5);
      }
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

  describe('where the copy stands over it, as each room lands', () => {
    const COPY_BELOW_MIDDLE = 180;
    const sweep = (widths: readonly number[], heights: readonly number[]) =>
      widths.flatMap((width) => heights.map((height) => ({ width, height })));

    const lit = ({ width, height }: { width: number; height: number }) => {
      const geometry = stageGeometry(width, height);
      const land = backdropOf(STAGES, width);
      const { rooms, columns, cell } = worldOf(STAGES, width);
      const bottom = geometry.mobile ? height / 2 : geometry.middle + COPY_BELOW_MIDDLE;
      const found = new Set<string>();
      for (const room of rooms) {
        if (!room || !land) continue;
        const half = room.side === 'right' ? [0, columns / 2] : [columns / 2, columns];
        const [from = 0, to = columns] = geometry.mobile ? [0, columns] : half;
        const [top, under] = [-geometry.middle, bottom - geometry.middle].map((px) => room.row + px / cell);
        for (let y = Math.max(0, Math.floor(top ?? 0)); y < (under ?? 0); y++) {
          for (let x = Math.ceil(from); x < to; x++) {
            const ink = land.cells[y * land.columns + x] ?? 0;
            if (ink && !DARKEST_INKS.has(ink)) found.add(`ink ${ink} at room row ${room.row} + ${y - room.row}`);
          }
        }
      }
      return [...found];
    };

    it.each(sweep([1024, 1280, 1440, 1680, 1920], [600, 720, 900, 1080, 1200]))(
      'leaves only its darkest inks from the top of a $width×$height screen to just below its middle, in the copy’s half',
      (viewport) => {
        expect(lit(viewport)).toEqual([]);
      },
    );

    it.each(sweep([320, 360, 390, 430], [568, 667, 844, 932]))(
      'leaves only its darkest inks across the top half of a $width×$height phone',
      (viewport) => {
        expect(lit(viewport)).toEqual([]);
      },
    );

    const worstUnderTheStart = ({ width, height }: { width: number; height: number }) => {
      const geometry = stageGeometry(width, height);
      const start = STAGES.findIndex((stage) => stage?.road !== undefined);
      const { walk } = stageMotion(STAGES, start, pinnedStage(0.6), geometry, false);
      const land = backdropOf(STAGES, width);
      const room = walk?.world.rooms[start];
      if (!walk || !land || !room) return 0;
      const { columns, cell } = walk.world;
      const sky = skyOf(walk.world);
      const bottom = geometry.mobile ? height / 2 : geometry.middle + COPY_BELOW_MIDDLE;
      const [from, to] = geometry.mobile
        ? [0, columns]
        : room.side === 'right'
          ? [0, columns / 2]
          : [columns / 2, columns];
      const rowAt = (px: number) => walk.camera + (px - geometry.middle) / cell;
      const behind = (x: number, y: number): Rgb => {
        const ink = y >= 0 ? (land.cells[y * land.columns + x] ?? 0) : 0;
        if (ink) return BACKDROP_INKS[ink] ?? BG;
        if (y < 0) return SKY_TOP;
        if (y >= sky.rows) return BG;
        const at = (y * sky.columns + x) * 4;
        return [...sky.pixels.slice(at, at + 3)] as unknown as Rgb;
      };
      let worst = Number.POSITIVE_INFINITY;
      for (let y = Math.floor(rowAt(0)); y < rowAt(bottom); y++) {
        for (let x = Math.ceil(from); x < to; x++) {
          const ground = behind(x, y);
          for (const text of [INK, MUTED_INK, TANUKI_ORANGE]) {
            worst = Math.min(worst, contrast(screened(text, ground), screened(BG, ground)));
          }
        }
      }
      return worst;
    };

    it.each([
      ...sweep([1024, 1280, 1440, 1680, 1920], [600, 720, 900, 1080, 1200]),
      ...sweep([320, 360, 390, 430], [568, 667, 844, 932]),
    ])(
      'keeps the start’s copy at AA over the sky and land behind it, as the start lands on a $width×$height screen',
      (viewport) => {
        expect(worstUnderTheStart(viewport)).toBeGreaterThanOrEqual(4.5);
      },
    );
  });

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
