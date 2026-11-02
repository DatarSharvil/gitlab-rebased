import { mix, type Rgb, TANUKI_ORANGE, TANUKI_PINK, TANUKI_PURPLE } from './palette';
import { clamp } from './stage';

export const ROAD_LEVEL = 5;

const COOLS_BY = 900;
const PINK_AT = 0.38;

export const roadColour = (behind: number): Rgb => {
  const u = clamp(behind / COOLS_BY);
  return u < PINK_AT
    ? mix(TANUKI_ORANGE, TANUKI_PINK, u / PINK_AT)
    : mix(TANUKI_PINK, TANUKI_PURPLE, (u - PINK_AT) / (1 - PINK_AT));
};
