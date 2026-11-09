import { describe, expect, it } from 'vitest';
import { formatFigure } from './figureFormat';

describe('the formatted figure', () => {
  it("groups thousands with commas, as the rest of the site does whatever the reader's locale", () => {
    expect(formatFigure(1_000_000)).toBe('1,000,000');
    expect(formatFigure(2289)).toBe('2,289');
    expect(formatFigure(0)).toBe('0');
  });
});
