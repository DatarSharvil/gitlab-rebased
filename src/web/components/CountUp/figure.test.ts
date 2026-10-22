import { describe, expect, it } from 'vitest';
import { countUpFigure } from './figure';

describe('countUpFigure', () => {
  it('groups thousands with commas, as the count-up does', () => {
    expect(countUpFigure(1372, 0)).toBe('1,372');
  });

  it('shows the decimal places asked for', () => {
    expect(countUpFigure(188.84, 1)).toBe('188.8');
    expect(countUpFigure(50, 1)).toBe('50.0');
  });
});
