import { describe, expect, it } from 'vitest';
import { sumBy } from './sums';

describe('sumBy', () => {
  it('counts the records under each key, in the order the keys first appear', () => {
    expect([...sumBy(['opened', 'closed', 'opened'], (state) => state)]).toStrictEqual([
      ['opened', 2],
      ['closed', 1],
    ]);
  });

  it('adds up what each record weighs under its key', () => {
    const statuses = [
      { status: 'SUCCESS', count: 3 },
      { status: 'FAILED', count: 1 },
      { status: 'SUCCESS', count: 4 },
    ];

    expect(
      sumBy(
        statuses,
        ({ status }) => status,
        ({ count }) => count,
      ),
    ).toStrictEqual(
      new Map([
        ['SUCCESS', 7],
        ['FAILED', 1],
      ]),
    );
  });

  it('leaves out a record with no key, and keeps a key of 0', () => {
    expect(sumBy([3, null, 0, undefined, 3], (weight) => weight)).toStrictEqual(
      new Map([
        [3, 2],
        [0, 1],
      ]),
    );
  });
});
