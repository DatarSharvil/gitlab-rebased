import { afterEach, describe, expect, it } from 'vitest';
import { computed, effectScope } from 'vue';
import type { EpicBuckets, IssueBuckets, MergeRequestBuckets } from '../../projections/population';
import { type Showing, useShowing } from './useShowing';

type Shown = { id: string; title: string };
type Withheld = { id: string };

const shown = (id: string): Shown => ({ id, title: `title of ${id}` });
const withheld = (id: string): Withheld => ({ id });

const mergeRequests = (open: Shown[], redacted: Withheld[] = []): MergeRequestBuckets<Shown, Withheld> => ({
  publicMergeRequests: open,
  privateMergeRequests: redacted,
});

const issues = (open: Shown[], redacted: Withheld[] = []): IssueBuckets<Shown, Withheld> => ({
  publicIssues: open,
  privateIssues: redacted,
});

const epics = (open: Shown[], redacted: Withheld[] = []): EpicBuckets<Shown, Withheld> => ({
  publicEpics: open,
  privateEpics: redacted,
});

const scopes: ReturnType<typeof effectScope>[] = [];

const island = (): Showing => {
  const scope = effectScope();
  scopes.push(scope);
  const showing = scope.run(useShowing);
  if (!showing) throw new Error('the scope refused to run');
  return showing;
};

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
});

describe('useShowing', () => {
  it('shows the itemised bucket until a reader asks for the rest', () => {
    const showing = island();
    const family = mergeRequests([shown('1')], [withheld('2')]);

    expect(showing.of(family)).toHaveLength(1);

    showing.includePrivate.value = true;

    expect(showing.of(family)).toHaveLength(2);
  });

  it('is read through a computed, so a figure redraws when the reader flips it', () => {
    const showing = island();
    const family = issues([shown('1')], [withheld('2'), withheld('3')]);
    const total = computed(() => showing.of(family).length);

    expect(total.value).toBe(1);

    showing.includePrivate.value = true;

    expect(total.value).toBe(3);
  });

  it.each([
    ['merge requests', mergeRequests([shown('1')], [withheld('2')])],
    ['issues', issues([shown('1')], [withheld('2')])],
    ['epics', epics([shown('1')], [withheld('2')])],
  ])('offers the control over %s that withhold something', (_kind, family) => {
    expect(island().offered(family)).toBe(true);
  });

  it.each([
    ['a family withholding nothing', mergeRequests([shown('1')])],
    ['a family with nothing at all', mergeRequests([])],
    ['a family that never arrived', undefined],
  ])('does not offer the control over %s', (_case, family) => {
    expect(island().offered(family)).toBe(false);
  });

  it('offers the control where any of the families drawn at once withholds something', () => {
    const showing = island();

    expect(showing.offered(mergeRequests([shown('1')]), mergeRequests([shown('2')], [withheld('3')]))).toBe(true);
    expect(showing.offered(mergeRequests([shown('1')]), mergeRequests([shown('2')]))).toBe(false);
  });

  it.each([
    ['a family withholding nothing', mergeRequests([shown('1')])],
    ['a family that never arrived', undefined],
  ])('moves no figure over %s, which is why the control is not offered there', (_case, family) => {
    const showing = island();
    const withTheControlOff = showing.of(family);

    showing.includePrivate.value = true;

    expect(showing.offered(family)).toBe(false);
    expect(showing.of(family)).toEqual(withTheControlOff);
  });

  it('gives each island its own choice, so one reader flipping it leaves the others alone', () => {
    const one = island();
    const another = island();
    const family = epics([shown('1')], [withheld('2')]);

    one.includePrivate.value = true;

    expect([one.of(family).length, another.of(family).length]).toEqual([2, 1]);
  });
});
