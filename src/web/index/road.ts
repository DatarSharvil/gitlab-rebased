import { mix, type Rgb, TANUKI_ORANGE, TANUKI_PINK, TANUKI_PURPLE } from './palette';
import { clamp, smooth } from './stage';

export const SPAN = 24;

export const ROAD_LEVEL = 5;

const COOLS_BY = 900;
const PINK_AT = 0.38;
const STEP = 0.6;

export const roadColour = (behind: number): Rgb => {
  const u = clamp(behind / COOLS_BY);
  return u < PINK_AT
    ? mix(TANUKI_ORANGE, TANUKI_PINK, u / PINK_AT)
    : mix(TANUKI_PINK, TANUKI_PURPLE, (u - PINK_AT) / (1 - PINK_AT));
};

export type Roads = readonly (number | undefined)[];

const nearest = (roads: Roads, room: number): number => {
  for (let reach = 0; reach <= roads.length + Math.abs(room); reach++) {
    const before = roads[room - reach];
    if (before !== undefined) return before;
    const after = roads[room + reach];
    if (after !== undefined) return after;
  }
  return 0;
};

export const roomAt = (world: number): number => Math.round(world / SPAN);

export const roadLevel = (roads: Roads, world: number): number => nearest(roads, roomAt(world));

export const roadY = (roads: Roads, world: number): number => {
  const room = Math.floor(world / SPAN);
  const edge = (room + 0.5) * SPAN;
  const here = nearest(roads, room);
  const next = nearest(roads, room + 1);
  return here + (next - here) * smooth((world - edge + STEP) / (2 * STEP));
};
