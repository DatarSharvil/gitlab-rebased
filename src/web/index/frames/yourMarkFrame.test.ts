import { describe, expect, it } from 'vitest';
import { archetype } from '../archetype';
import { FIXTURES } from './figureFixtures';
import { shownCopy } from './frameCopy';
import { yourMarkCopy } from './yourMarkFrame';

const PIONEER = archetype(FIXTURES.pioneer.figures);

const FACT = 'A tree records each year in a ring. A wide ring means a good year.';

describe('the your-mark frame copy', () => {
  it('names the reader’s archetype and counts the cells of their imprint', () => {
    expect(shownCopy(yourMarkCopy({ archetype: PIONEER, cells: 212 }))).toEqual({
      headline: 'You left an imprint.',
      body: [
        ['You’re the ', { text: 'Pioneer', key: true }, '.'],
        ['Every year leaves a ring, and no two are alike.'],
        ['This one is yours, and it’s a good one.'],
      ],
      fact: FACT,
      caption: [
        ['archetype', 'pioneer'],
        ['cells', '212'],
      ],
    });
  });

  it('drops the archetype clause and its caption when the run could not read diff statistics', () => {
    expect(shownCopy(yourMarkCopy({ archetype: null, cells: 341 }))).toEqual({
      headline: 'You left an imprint.',
      body: [['Every year leaves a ring, and no two are alike.'], ['This one is yours, and it’s a good one.']],
      fact: FACT,
      caption: [['cells', '341']],
    });
  });

  it('calls no empty year a good one', () => {
    expect(shownCopy(yourMarkCopy({ archetype: PIONEER, cells: 0 })).body.at(-1)).toEqual([
      'This one has no merged work in it yet.',
    ]);
  });
});
