import { describe, expect, it } from 'vitest';
import { markupOutsideRebased as markup } from './rebased_markup';

const pill = (list: string) =>
  /\bgl-rounded-(?:full|base)\b/.test(list) &&
  /\bgl-px-\d/.test(list) &&
  /\bgl-py-\d/.test(list) &&
  /\bgl-text-sm\b/.test(list);

describe('the Rebased badge', () => {
  it('is the only badge: no small, padded, rounded pill of text built by hand', () => {
    const handBuilt = markup.flatMap(({ name, source }) =>
      [...source.matchAll(/\bclass="([^"]*)"/g)].filter(([, list]) => pill(list)).map(() => name),
    );
    expect(
      [...new Set(handBuilt)],
      'These style a small, padded, rounded pill of text by hand. Draw a badge with RebasedBadge, and a control with RebasedButton.',
    ).toEqual([]);
  });
});
