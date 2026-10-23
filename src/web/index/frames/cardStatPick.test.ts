import { describe, expect, it } from 'vitest';
import { loadPick, pickCount, pickedOf, savePick, togglePick } from './cardStatPick';
import { FIXTURES } from './figureFixtures';
import { cardStats } from './yourCardFrame';

const offered = cardStats({ ...FIXTURES.guardian.figures, capabilities: FIXTURES.guardian.capabilities });

describe('picking the card’s stats', () => {
  it('starts from the first three stats on offer', () => {
    expect(pickedOf(offered, null)).toEqual(['merged', 'reviews', 'people']);
  });

  it('keeps a stored pick as it is', () => {
    expect(pickedOf(offered, ['haul'])).toEqual(['haul']);
  });

  it('adds a stat that was off and takes away one that was on', () => {
    expect(togglePick(['merged', 'reviews'], 'streak')).toEqual(['merged', 'reviews', 'streak']);
    expect(togglePick(['merged', 'reviews'], 'merged')).toEqual(['reviews']);
  });

  it('counts the shown stats against those on offer', () => {
    expect(pickCount(offered, ['merged', 'reviews', 'people'])).toBe('3 of 6');
    expect(pickCount(offered.slice(0, 3), ['merged', 'fastest'])).toBe('1 of 3');
    expect(pickCount(offered, [])).toBe('0 of 6');
  });
});

const memory = (seed: Record<string, string> = {}) => {
  const items = new Map(Object.entries(seed));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
};

const broken = () => {
  throw new Error('storage is blocked');
};

describe('remembering the pick in this browser', () => {
  it('reads back what it saved', () => {
    const storage = memory();
    savePick(() => storage, ['streak', 'merged']);
    expect(loadPick(() => storage)).toEqual(['streak', 'merged']);
  });

  it('remembers picking none', () => {
    const storage = memory();
    savePick(() => storage, []);
    expect(loadPick(() => storage)).toEqual([]);
  });

  it('has no pick when nothing is stored', () => {
    expect(loadPick(() => memory())).toBeNull();
  });

  it('ignores a stored value that is not a list of stats', () => {
    for (const stored of ['not json', '{"a":1}', '["merged","sparkles"]', '[0,1,2]', '["merged","merged"]']) {
      expect(loadPick(() => memory({ 'rebased:stats': stored }))).toBeNull();
    }
  });

  it('carries on without storage when the browser blocks it', () => {
    expect(loadPick(broken)).toBeNull();
    expect(() => savePick(broken, ['merged'])).not.toThrow();
    const full = { getItem: () => null, setItem: broken };
    expect(() => savePick(() => full, ['merged'])).not.toThrow();
  });
});
