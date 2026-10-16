import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

const REBASED = 'src/web/components/rebased/';
const markup = sourcesOf('web').filter(({ name }) => /\.(vue|astro)$/.test(name) && !name.startsWith(REBASED));

const card = (list: string) =>
  /\bgl-border-1\b/.test(list) &&
  /\bgl-rounded-(?:lg|xl)\b/.test(list) &&
  /\bgl-bg-(?:default|subtle|feedback-\w+)\b/.test(list) &&
  /\bgl-p-[4-9]\b/.test(list) &&
  !/\bgl-shadow-/.test(list);

describe('the Rebased card', () => {
  it('is the only card: no filled, bordered, rounded box padded like one, a popover’s shadow aside', () => {
    const handBuilt = markup.flatMap(({ name, source }) =>
      [...source.matchAll(/\bclass="([^"]*)"/g)].filter(([, list]) => card(list)).map(() => name),
    );
    expect([...new Set(handBuilt)]).toEqual([]);
  });
});
