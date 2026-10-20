import { describe, expect, it } from 'vitest';
import { markupOutsideRebased as markup } from './rebased_markup';

const subtleCards = (source: string) =>
  [...source.matchAll(/<RebasedCard\b[^>]*\bvariant="subtle"[^>]*>([\s\S]*?)<\/RebasedCard>/g)].map(([, body]) => body);

describe('the Rebased stat', () => {
  it('is the only stat tile: no subtle card holding a 700-size figure', () => {
    const handBuilt = markup.flatMap(({ name, source }) =>
      subtleCards(source)
        .filter((body) => /\bgl-text-700-fixed\b/.test(body))
        .map(() => name),
    );
    expect([...new Set(handBuilt)]).toEqual([]);
  });
});
