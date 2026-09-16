import { describe, expect, it } from 'vitest';
import { asyncLocalScope } from './async_scope';

const tick = () => new Promise((done) => setImmediate(done));

describe('the async scope the command line runs under', () => {
  it('names no processor outside every scope', () => {
    expect(asyncLocalScope().current()).toBeUndefined();
  });

  // A variable set on the way in would answer with whichever scope was entered last, which is the
  // whole reason the charge follows the call: the pipeline overlaps requests, and one day processors.
  it('answers with the scope the caller is inside, across awaits and across one running beside it', async () => {
    const scope = asyncLocalScope();
    const seen: string[] = [];

    await Promise.all([
      scope.run('epics', async () => {
        await tick();
        seen.push(`epics saw ${scope.current()}`);
        await tick();
        seen.push(`epics saw ${scope.current()}`);
      }),
      scope.run('issues', async () => {
        seen.push(`issues saw ${scope.current()}`);
        await tick();
        seen.push(`issues saw ${scope.current()}`);
      }),
    ]);

    expect(seen.sort()).toEqual(['epics saw epics', 'epics saw epics', 'issues saw issues', 'issues saw issues']);
    expect(scope.current()).toBeUndefined();
  });

  it('hands back what the work answered', async () => {
    await expect(asyncLocalScope().run('epics', () => Promise.resolve('an answer'))).resolves.toBe('an answer');
  });
});
