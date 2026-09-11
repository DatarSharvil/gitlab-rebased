import { describe, expect, it } from 'vitest';
import { inProject, projectFilterOptions, projectPaths } from './projectFilter';

describe('projectPaths', () => {
  it('names every path once, sorted, across the families given', () => {
    expect(projectPaths([{ projectFullPath: 'z/one' }], [{ projectFullPath: 'a/two' }, { projectFullPath: 'z/one' }])).toEqual(['a/two', 'z/one']); // prettier-ignore
  });

  // Every dropdown on the page is built from this, and a blank option selects a project nobody has.
  it('leaves out a record that names no project', () => {
    expect(projectPaths([{ projectFullPath: '' }, { projectFullPath: 'a/two' }])).toEqual(['a/two']);
  });

  it('names nothing when no record does', () => {
    expect(projectPaths()).toEqual([]);
  });
});

describe('projectFilterOptions', () => {
  it('offers every path once, with `all` sorted among them', () => {
    expect(projectFilterOptions([{ projectFullPath: 'z/one' }], [{ projectFullPath: 'a/two' }, { projectFullPath: 'z/one' }])).toEqual(['a/two', 'all', 'z/one']); // prettier-ignore
  });

  it('offers `all` alone when no record names a project', () => {
    expect(projectFilterOptions()).toEqual(['all']);
  });
});

describe('inProject', () => {
  const records = [{ projectFullPath: 'a/one' }, { projectFullPath: 'b/two' }, { projectFullPath: 'a/one' }];

  it('leaves the records of the project selected', () => {
    expect(inProject(records, 'a/one')).toEqual([{ projectFullPath: 'a/one' }, { projectFullPath: 'a/one' }]);
  });

  it('leaves every record while `all` is selected', () => {
    expect(inProject(records, 'all')).toBe(records);
  });

  it('leaves nothing for a project none of them is in', () => {
    expect(inProject(records, 'c/three')).toEqual([]);
  });
});
