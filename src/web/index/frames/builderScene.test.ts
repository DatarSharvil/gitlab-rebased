import { describe, expect, it } from 'vitest';
import type { ArchetypeKey } from '../archetype';
import { builderScene, SCENE, SCENE_INKS } from './builderScene';

const KEYS: ArchetypeKey[] = ['guardian', 'mentor', 'engine', 'pioneer', 'refactorer', 'artisan'];

const ORANGE = SCENE_INKS.findIndex(([r]) => r === 252);

const inkAt = (key: ArchetypeKey | null, x: number, y: number) => builderScene(key).cells[y * SCENE.width + x];

describe('a builder’s scene', () => {
  it('is a grid of the card’s inks, the size of the card’s picture', () => {
    for (const key of [...KEYS, null]) {
      const { cells } = builderScene(key);
      expect(cells).toHaveLength(SCENE.width * SCENE.height);
      expect(Math.max(...cells)).toBeLessThan(SCENE_INKS.length);
    }
  });

  it('gives every archetype a scene of its own', () => {
    const scenes = KEYS.map((key) => builderScene(key).cells.join(''));
    expect(new Set(scenes).size).toBe(KEYS.length);
  });

  it('draws the same scene every time', () => {
    for (const key of KEYS) expect(builderScene(key)).toEqual(builderScene(key));
  });

  it('stands the hero on the ground in every scene, and alone when the archetype is unknown', () => {
    const heroes: [ArchetypeKey | null, number][] = [
      ['guardian', 14],
      ['mentor', 26],
      ['engine', 10],
      ['pioneer', 11],
      ['refactorer', 18],
      ['artisan', 8],
      [null, 14],
    ];
    for (const [key, x] of heroes) expect(inkAt(key, x + 2, SCENE.ground - 3)).toBe(ORANGE);
    const open = builderScene(null).cells;
    expect([...open.slice(0, (SCENE.ground - 9) * SCENE.width)].filter((ink) => ink === ORANGE)).toEqual([]);
  });

  it('lays the ground under every scene and the guardian’s castle above it', () => {
    for (const key of [...KEYS, null]) expect(inkAt(key, 30, SCENE.ground)).toBeGreaterThan(0);
    expect(inkAt('guardian', 56, SCENE.ground - 45)).toBeGreaterThan(0);
    expect(inkAt(null, 56, SCENE.ground - 45)).toBe(0);
  });

  it('keeps the stars that the scene leaves showing, in the sky', () => {
    for (const key of [...KEYS, null]) {
      const { stars } = builderScene(key);
      expect(stars.length).toBeGreaterThan(0);
      for (const { y } of stars) expect(y).toBeLessThan(SCENE.ground);
    }
  });
});
