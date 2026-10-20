import { afterEach, describe, expect, it } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import type { MergeRequestBuckets } from '../../projections/population';
import { useRecordFilter } from './useRecordFilter';

type Item = { id: string; month: string; milestone?: string; projectFullPath?: string };
type By = 'month' | 'milestone';

const item = (id: string, month: string, more: Partial<Item> = {}): Item => ({ id, month, ...more });

const grouping = (offered: () => By[] = () => ['month', 'milestone']) => ({
  offered: () => offered().map((value) => ({ value, text: value })),
  options: (items: Item[], by: By) => [...new Set(items.flatMap((each) => each[by] ?? []))],
  matching: (items: Item[], by: By, selected: string) => items.filter((each) => each[by] === selected),
});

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
  it('resets a Show choice the role no longer offers to All', async () => {
    const filter = island(() =>
      useRecordFilter({
        byRole: () => ({ authored: [item('1', 'March')], reviewed: [item('2', 'April')] }),
        grouping: grouping(),
      }),
    );

    filter.show.value = 'March';
    filter.role.value = 'reviewed';
    await nextTick();

    expect(filter.show.value).toBe('');
    expect(ids(filter.records.value)).toEqual(['2']);
  });

  it('resets a project choice the role no longer offers to All', async () => {
    const filter = island(() =>
      useRecordFilter({
        byRole: () => ({
          authored: [item('1', 'March', { projectFullPath: 'acme/web' })],
          reviewed: [item('2', 'March', { projectFullPath: 'acme/api' })],
        }),
      }),
    );

    filter.project.value = 'acme/web';
    filter.role.value = 'reviewed';
    await nextTick();

    expect(filter.project.value).toBe('');
    expect(ids(filter.records.value)).toEqual(['2']);
  });

  it('resets a milestone picked under issues once epics offer only the month', async () => {
    const itemType = ref<'issues' | 'epics'>('issues');
    const issues = [item('issue', 'March', { milestone: '17.6' })];
    const epics = [item('epic', 'March')];
    const filter = island(() =>
      useRecordFilter({
        byRole: () => ({ authored: itemType.value === 'issues' ? issues : epics }),
        grouping: grouping(() => (itemType.value === 'issues' ? ['month', 'milestone'] : ['month'])),
      }),
    );

    filter.groupBy.value = 'milestone';
    await nextTick();
    filter.show.value = '17.6';
    itemType.value = 'epics';
    await nextTick();

    expect([filter.groupBy.value, filter.show.value]).toEqual(['month', '']);
    expect(ids(filter.records.value)).toEqual(['epic']);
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
            item('1', 'March', { projectFullPath: 'zebra/z' }),
            item('2', 'March', { projectFullPath: 'acme/a' }),
            item('3', 'April', { projectFullPath: 'zebra/z' }),
          ],
        }),
      }),
    );

    expect(filter.projectOptions.value.map(({ text }) => text)).toEqual(['All projects', 'acme/a', 'zebra/z']);

    filter.project.value = 'zebra/z';

    expect(ids(filter.records.value)).toEqual(['1', '3']);
  });

  it('keeps the records of the Show choice under the Group by chosen', () => {
    const filter = island(() =>
      useRecordFilter({
        byRole: () => ({ authored: [item('1', 'March', { milestone: '17.6' }), item('2', 'April')] }),
        grouping: grouping(),
      }),
    );

    expect(filter.showOptions.value.map(({ value }) => value)).toEqual(['', 'March', 'April']);

    filter.show.value = 'April';

    expect(ids(filter.records.value)).toEqual(['2']);
  });

  it('counts what the role withholds, draws it in on request, and withholds nothing under a project', () => {
    const merged: MergeRequestBuckets<Item, Item> = {
      publicMergeRequests: [item('open', 'March', { projectFullPath: 'acme/web' })],
      privateMergeRequests: [item('private 1', 'March'), item('private 2', 'March')],
    };
    const filter = island(() => useRecordFilter({ byRole: () => ({ authored: merged }) }));

    expect([filter.withheld.value, filter.records.value.length]).toEqual([2, 1]);

    filter.includePrivate.value = true;

    expect(filter.records.value).toHaveLength(3);

    filter.project.value = 'acme/web';

    expect([filter.withheld.value, filter.records.value.length]).toEqual([0, 1]);
  });
});
