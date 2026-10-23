import { describe, expect, it } from 'vitest';
import { ARCHETYPE_KEYS } from '../../testing/archetypes';
import { GRAIN_SIZE, grainTile, type MaterialLayer, material } from './cardMaterial';

const kinds = (layers: readonly MaterialLayer[]) => layers.map(({ kind }) => kind);

describe('the card materials', () => {
  it('gives every archetype, and a reader without one, its own material', () => {
    const all = [...ARCHETYPE_KEYS, null].map((key) => JSON.stringify(material(key)));
    expect(new Set(all).size).toBe(7);
  });

  it('draws the same material every time, so a saved card matches the one on screen', () => {
    expect(material('refactorer')).toBe(material('refactorer'));
    expect(JSON.stringify(material('artisan'))).toEqual(JSON.stringify(material('artisan')));
  });

  it.each([
    ['guardian', ['dither', 'grain']],
    ['mentor', ['linear', 'radial', 'radial', 'grain', 'grain']],
    ['engine', ['fill', 'rects', 'circle']],
    ['pioneer', ['fill', 'radial', 'radial', 'radial', 'radial', 'radial', 'grain', 'grain']],
    ['refactorer', ['fill', 'glyphs', 'grain']],
    ['artisan', ['linear', 'linear', 'specks', 'grain']],
    [null, ['fill', 'grain']],
  ] as const)('builds the %s material from its own layers, grained or not', (key, layers) => {
    expect(kinds(material(key))).toEqual(layers);
  });
});

describe('the grain tile', () => {
  it('is 160 by 160 grey pixels, fully opaque, the same every time', () => {
    const tile = grainTile();
    expect(tile).toHaveLength(GRAIN_SIZE * GRAIN_SIZE * 4);
    expect(tile[0]).toBe(tile[1]);
    expect(tile[1]).toBe(tile[2]);
    expect(tile[3]).toBe(255);
    expect(grainTile()).toEqual(tile);
  });
});
