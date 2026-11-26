import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../testing/memoryStorage';
import { FIXTURE_YEAR, ROUTE_CASES } from './figureFixtures';
import { runMemory } from './runMemory';
import { type Journey, runPlan } from './runPlan';

const { subject, figures } = ROUTE_CASES.private;
const planOn = (journey?: Journey) => runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }, journey);

const browser = () => {
  const local = new Map<string, string>();
  const tab = new Map<string, string>();
  const memoryOf = (journey?: Journey) =>
    runMemory(subject.username, FIXTURE_YEAR, {
      finished: () => memoryStorage(local),
      left: () => memoryStorage(tab),
    })(planOn(journey));
  return { local, tab, memoryOf };
};

describe('what a run keeps in the browser', () => {
  it('marks the reader’s own year finished, and keeps and clears its place', () => {
    const { memoryOf } = browser();
    const own = memoryOf();

    own.finished.mark();
    own.left.set('private', 'first-commit');
    expect([own.finished.has(), own.left.get()]).toEqual([true, { route: 'private', id: 'first-commit' }]);
    own.left.remove();
    expect(own.left.get()).toBeUndefined();
  });

  it.each(['sample-code', 'sample-collaboration'] as const)(
    'keeps nothing of the %s: no finished run, and no place kept or cleared',
    (journey) => {
      const { local, tab, memoryOf } = browser();
      memoryOf().left.set('private', 'first-commit');
      const kept = [...tab];
      const sample = memoryOf(journey);

      sample.finished.mark();
      sample.left.set('code', 'camp');
      sample.left.remove();
      expect([...local]).toEqual([]);
      expect([...tab]).toEqual(kept);
    },
  );

  it('reads the reader’s own finished run and place while a sample is played', () => {
    const { memoryOf } = browser();
    memoryOf().finished.mark();
    memoryOf().left.set('private', 'first-commit');

    const sample = memoryOf('sample-code');
    expect([sample.finished.has(), sample.left.get()]).toEqual([true, { route: 'private', id: 'first-commit' }]);
  });
});
