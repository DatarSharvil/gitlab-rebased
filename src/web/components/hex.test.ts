import { describe, expect, it } from 'vitest';
import { hexRGB } from './hex';

describe('a hex colour', () => {
  it('reads into its red, green and blue channels', () => {
    expect(hexRGB('#fb8017')).toEqual([251, 128, 23]);
    expect(hexRGB('#FC6D26')).toEqual([252, 109, 38]);
  });

  it('reads the three-digit shorthand', () => {
    expect(hexRGB('#fff')).toEqual([255, 255, 255]);
    expect(hexRGB('#08c')).toEqual([0, 136, 204]);
  });

  it('reads no number out of what is not a hex colour', () => {
    expect(hexRGB('none')).toEqual([Number.NaN, Number.NaN, Number.NaN]);
  });
});
