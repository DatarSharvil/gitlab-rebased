import { type FrameStage, lerp, MD_BREAKPOINT, type StageSide, smooth } from './stage';

const CELL = { wide: 6, narrow: 5 };
const FIRST_ROW = 230;
export const HORIZON = FIRST_ROW - 46;
const ROOM_ROWS = 110;
const ROOM_AT = { left: 0.28, right: 0.72, narrow: 0.57 };
const LANE = { wide: 0.5, narrow: 0.14 };
const LEAN = 0.07;
const WOBBLE = { wide: 4, narrow: 2 };
const TURN = { after: 10, over: 60 };
const STRAIGHTENS_OVER = 12;

export interface WorldRoom {
  row: number;
  side: StageSide;
  column: number;
  straight?: number;
}

export interface World {
  cell: number;
  columns: number;
  mobile: boolean;
  rooms: readonly (WorldRoom | undefined)[];
  road: { start: number; end: number } | undefined;
  spineX: (row: number) => number;
}

const spine = (rooms: readonly WorldRoom[], columns: number, mobile: boolean) => {
  const lane = Math.round(columns * LANE[mobile ? 'narrow' : 'wide']);
  const lean = mobile ? 0 : Math.round(columns * LEAN);
  const wobble = WOBBLE[mobile ? 'narrow' : 'wide'];
  const toward = (room: WorldRoom | undefined) => (room?.side === 'left' ? -1 : 1);
  const winding = (row: number): number => {
    const next = rooms.findIndex((room) => room.row > row);
    const [from, to] = [rooms[next - 1], rooms[next]];
    if (!from || !to) return lane + lean * toward(from ?? to ?? rooms.at(-1));
    const leaning = lerp(toward(from), toward(to), smooth((row - from.row - TURN.after) / TURN.over));
    const bend = (next % 2 ? 1 : -1) * wobble * Math.sin((Math.PI * (row - from.row)) / (to.row - from.row));
    return lane + lean * leaning + bend;
  };
  return (row: number): number => {
    const ahead = rooms.find(
      (room) => room.straight && room.row >= row && room.row - room.straight - STRAIGHTENS_OVER < row,
    );
    if (!ahead?.straight) return Math.round(winding(row));
    const before = ahead.row - ahead.straight - row;
    return Math.round(lerp(winding(ahead.row), winding(row), smooth(before / STRAIGHTENS_OVER)));
  };
};

export const worldOf = (stages: readonly (FrameStage | undefined)[], width: number): World => {
  const mobile = width < MD_BREAKPOINT;
  const cell = mobile ? CELL.narrow : CELL.wide;
  const columns = Math.ceil(width / cell);
  let next = FIRST_ROW;
  const rooms = stages.map((stage) => {
    if (stage?.road === undefined) return undefined;
    const row = next;
    next += ROOM_ROWS;
    const side = mobile ? 'right' : (stage.side ?? 'right');
    const column = Math.round(columns * ROOM_AT[mobile ? 'narrow' : side]);
    return { row, side, column, ...(stage.straight ? { straight: stage.straight } : {}) };
  });
  const onRoad = rooms.filter((room) => room !== undefined);
  const [first, last] = [onRoad[0], onRoad.at(-1)];
  return {
    cell,
    columns,
    mobile,
    rooms,
    road: first && last ? { start: first.row, end: last.row } : undefined,
    spineX: spine(onRoad, columns, mobile),
  };
};
