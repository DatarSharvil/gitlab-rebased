import { describe, expect, it } from 'vitest';
import { isYear } from './years';

describe('a year', () => {
  it.each(['2019', '2026', '9999'])('is four digits: %s', (value) => {
    expect(isYear(value)).toBe(true);
  });

  it.each([
    ['two digits', '25'],
    ['four with a leading zero, which is two digits to the date constructor', '0025'],
    ['five', '20265'],
    ['a word', 'last'],
    ['nothing at all', ''],
    ['a number with a year in it', '2026.5'],
    ['one spelled in another script', '٢٠٢٦'],
    ['a path a rest parameter collected', '2026/extra'],
    ['one with a newline after it, which anchors alone would admit', '2026\n'],
  ])('is not %s', (_case, value) => {
    expect(isYear(value)).toBe(false);
  });
});
