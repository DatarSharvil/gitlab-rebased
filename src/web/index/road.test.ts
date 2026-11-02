import { describe, expect, it } from 'vitest';
import { TANUKI_ORANGE, TANUKI_PINK, TANUKI_PURPLE } from './palette';
import { roadColour } from './road';

describe('the road', () => {
  it('runs orange at the road’s head, through pink, to purple behind it', () => {
    expect(roadColour(0)).toEqual(TANUKI_ORANGE);
    expect(roadColour(900 * 0.38)).toEqual(TANUKI_PINK);
    expect(roadColour(10_000)).toEqual(TANUKI_PURPLE);
  });
});
