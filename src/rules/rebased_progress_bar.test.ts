import { describe, expect, it } from 'vitest';
import { markupOutsideRebased as markup } from './rebased_markup';

const track = (list: string) =>
  /\bgl-bg-strong\b/.test(list) && /\bgl-rounded-full\b/.test(list) && /\bgl-h-[1-4]\b/.test(list);

describe('the Rebased progress bar', () => {
  it('is the only progress bar: no strong, fully rounded track a few pixels high', () => {
    const handBuilt = markup.flatMap(({ name, source }) =>
      [...source.matchAll(/\bclass="([^"]*)"/g)].filter(([, list]) => track(list)).map(() => name),
    );
    expect([...new Set(handBuilt)]).toEqual([]);
  });
});
