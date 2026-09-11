import { afterEach, describe, expect, it, vi } from 'vitest';
import { speakingGerman } from '../node/testing/locale';
import { monthNameOf, monthsInOrder } from './months';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('monthNameOf', () => {
  it('names the month the timestamp falls in', () => {
    expect(monthNameOf('2024-03-15T00:00:00Z')).toBe('March');
  });

  it('names it in the locale the reader is running', () => {
    speakingGerman();

    expect(monthNameOf('2024-03-15T00:00:00Z')).toBe('März');
  });
});

describe('monthsInOrder', () => {
  it('offers each month present, in calendar order', () => {
    const timestamps = ['2024-03-15T00:00:00Z', '2024-01-02T00:00:00Z', '2024-11-30T00:00:00Z'];

    expect(monthsInOrder(timestamps)).toStrictEqual(['January', 'March', 'November']);
  });

  it('offers a month once however many timestamps fall in it', () => {
    expect(monthsInOrder(['2024-03-01T00:00:00Z', '2024-03-31T00:00:00Z'])).toStrictEqual(['March']);
  });

  it('has nothing to offer for no timestamps', () => {
    expect(monthsInOrder([])).toStrictEqual([]);
  });

  it('keeps calendar order under a non-English locale', () => {
    speakingGerman();

    expect(monthsInOrder(['2024-03-15T00:00:00Z', '2024-01-02T00:00:00Z'])).toStrictEqual(['Januar', 'März']);
  });
});
