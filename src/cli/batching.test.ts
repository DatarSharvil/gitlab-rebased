import { describe, expect, it } from 'vitest';
import { batchedByProject, ISSUE_BATCH, inBatches } from './batching';
import { CONNECTION_PAGE } from './client';

describe('inBatches', () => {
  it('cuts a list into runs of the size asked for, in the order it came', () => {
    expect(inBatches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('leaves a list that fits in one batch as one', () => {
    expect(inBatches([1, 2], 10)).toEqual([[1, 2]]);
  });

  // The shape a caller with nothing to ask about gets: no batches, and so no requests.
  it('makes no batch at all out of nothing', () => {
    expect(inBatches([], 10)).toEqual([]);
  });
});

describe('batchedByProject', () => {
  const inProject = (projectFullPath: string, iid: string) => ({ projectFullPath, iid });

  it('asks each project once for the records it holds', () => {
    const batched = batchedByProject(
      [inProject('group/one', '1'), inProject('group/two', '7'), inProject('group/one', '2')],
      (record) => record.projectFullPath,
      ISSUE_BATCH,
    );

    expect(batched).toEqual([
      { projectFullPath: 'group/one', batch: [inProject('group/one', '1'), inProject('group/one', '2')] },
      { projectFullPath: 'group/two', batch: [inProject('group/two', '7')] },
    ]);
  });

  // The bound the query answering has. A project holding more records than one request can carry
  // is asked twice rather than answered one record short.
  it('cuts a project holding more records than a batch can carry', () => {
    const batched = batchedByProject(
      [inProject('group/one', '1'), inProject('group/one', '2'), inProject('group/one', '3')],
      (record) => record.projectFullPath,
      2,
    );

    expect(batched.map(({ batch }) => batch.map((record) => record.iid))).toEqual([['1', '2'], ['3']]);
    expect(batched.every(({ projectFullPath }) => projectFullPath === 'group/one')).toBe(true);
  });

  it('takes whatever can be iterated, so a caller holding a map of records need not spread it', () => {
    const held = new Map([['a', inProject('group/one', '1')]]);

    expect(batchedByProject(held.values(), (record) => record.projectFullPath, ISSUE_BATCH)).toEqual([
      { projectFullPath: 'group/one', batch: [inProject('group/one', '1')] },
    ]);
  });
});

describe('ISSUE_BATCH', () => {
  it('asks about no more of a project\u2019s issues than one page of them can answer', () => {
    expect(ISSUE_BATCH).toBe(CONNECTION_PAGE);
  });
});
