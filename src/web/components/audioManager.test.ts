import { describe, expect, it } from 'vitest';
import { heldPlayback } from './audioManager';

const TRACKS = 4;

describe('where the music was left', () => {
  it('is nowhere for a reader who has never played it, who is started somewhere at random instead', () => {
    expect(heldPlayback(null, null, TRACKS)).toBeNull();
  });

  it('is the track and the second it was left at, for a reader coming back to a page', () => {
    expect(heldPlayback('2', '41.5', TRACKS)).toEqual({ trackIndex: 2, time: 41.5 });
  });

  it.each([
    ['a track this soundtrack no longer has', String(TRACKS), '10'],
    ['one before the first', '-1', '10'],
    ['one between two tracks', '1.5', '10'],
    ['something that is not a number at all', 'the-return-of-the-8-bit-era', '10'],
    ['nothing, which `Number` reads as the first track and nobody meant as one', '', '10'],
    ['a track padded out with space, which is not how one is written down', ' 2 ', '10'],
    ['one written in hex', '0x2', '10'],
    ['one written with an exponent', '2e0', '10'],
  ])(
    'is nowhere for %s, an element handed no source refusing to play rather than falling silent',
    (_case, at, time) => {
      expect(heldPlayback(at, time, TRACKS)).toBeNull();
    },
  );

  it.each([
    ['a second that is not a number', '1', 'halfway'],
    ['one before the start', '1', '-3'],
    ['one no clock reaches', '1', 'Infinity'],
    ['one padded out with space', '1', ' 12.5 '],
    ['none at all', '1', null],
    ['nothing, which `Number` reads as the start anyway', '1', ''],
  ])('is the start of the held track for %s', (_case, at, time) => {
    expect(heldPlayback(at, time, TRACKS)).toEqual({ trackIndex: 1, time: 0 });
  });

  it('is nowhere at all when the page carries no soundtrack', () => {
    expect(heldPlayback('0', '0', 0)).toBeNull();
  });
});
