import { afterEach, describe, expect, it } from 'vitest';
import { effectScope, nextTick } from 'vue';
import type { MergeRequestBuckets } from '../projections/population';
import { useRecordFilter } from './useRecordFilter';

type Item = { id: string; projectFullPath?: string };

const item = (id: string, more: Partial<Item> = {}): Item => ({ id, ...more });

const scopes: ReturnType<typeof effectScope>[] = [];

const island = <Filter>(run: () => Filter): Filter => {
  const scope = effectScope();
  scopes.push(scope);
  const filter = scope.run(run);
  if (!filter) throw new Error('the scope refused to run');
  return filter;
};

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
});

const ids = (items: Item[]) => items.map(({ id }) => id);

describe('useRecordFilter', () => {
  it('resets a project choice the role no longer offers to All', async () => {
    const filter = island(() =>
      useRecordFilter({
        byRole: () => ({
          authored: [item('1', { projectFullPath: 'acme/web' })],
          reviewed: [item('2', { projectFullPath: 'acme/api' })],
        }),
      }),
    );

    filter.project.value = 'acme/web';
    filter.role.value = 'reviewed';
    await nextTick();

    expect(filter.project.value).toBe('');
    expect(ids(filter.records.value)).toEqual(['2']);
  });

  it('offers the roles it is handed, always in the same order', () => {
    const filter = island(() => useRecordFilter({ byRole: () => ({ assigned: [], authored: [] }) }));

    expect(filter.roleOptions.value.map(({ value }) => value)).toEqual(['authored', 'assigned']);
    expect(filter.role.value).toBe('authored');
  });

  it('offers each project of the role once, in order, and keeps the records of the one chosen', () => {
    const filter = island(() =>
      useRecordFilter({
        byRole: () => ({
          authored: [
            item('1', { projectFullPath: 'zebra/z' }),
            item('2', { projectFullPath: 'acme/a' }),
            item('3', { projectFullPath: 'zebra/z' }),
          ],
        }),
      }),
    );

    expect(filter.projectOptions.value.map(({ text }) => text)).toEqual(['All projects', 'acme/a', 'zebra/z']);

    filter.project.value = 'zebra/z';

    expect(ids(filter.records.value)).toEqual(['1', '3']);
  });

  it('counts what the role withholds, draws it in on request, and withholds nothing under a project', () => {
    const merged: MergeRequestBuckets<Item, Item> = {
      publicMergeRequests: [item('open', { projectFullPath: 'acme/web' })],
      privateMergeRequests: [item('private 1'), item('private 2')],
    };
    const filter = island(() => useRecordFilter({ byRole: () => ({ authored: merged }) }));

    expect([filter.withheld.value, filter.records.value.length]).toEqual([2, 1]);

    filter.includePrivate.value = true;

    expect(filter.records.value).toHaveLength(3);

    filter.project.value = 'acme/web';

    expect([filter.withheld.value, filter.records.value.length]).toEqual([0, 1]);
  });
});
