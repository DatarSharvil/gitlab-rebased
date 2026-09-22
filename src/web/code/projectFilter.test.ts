import { describe, expect, it } from 'vitest';
import { EVERY_PROJECT, inProject, projectFilterOptions } from './projectFilter';

describe('projectFilterOptions', () => {
  it('offers no filter at all ahead of every path, each named once', () => {
    expect(
      projectFilterOptions(
        [{ projectFullPath: 'zebra/z' }],
        [{ projectFullPath: 'acme/a' }, { projectFullPath: 'zebra/z' }],
      ),
    ).toEqual([
      { value: EVERY_PROJECT, label: 'All Projects' },
      { value: 'acme/a', label: 'acme/a' },
      { value: 'zebra/z', label: 'zebra/z' },
    ]);
  });

  it('leaves out a record that names no project', () => {
    expect(projectFilterOptions([{ projectFullPath: '' }, { projectFullPath: 'a/two' }])).toEqual([
      { value: EVERY_PROJECT, label: 'All Projects' },
      { value: 'a/two', label: 'a/two' },
    ]);
  });

  it('elides the middle of a path too deep to show whole', () => {
    expect(projectFilterOptions([{ projectFullPath: 'acme/team/sub/deep' }])).toEqual([
      { value: EVERY_PROJECT, label: 'All Projects' },
      { value: 'acme/team/sub/deep', label: 'acme/…/deep' },
    ]);
  });

  it('offers no filter at all when no record names a project', () => {
    expect(projectFilterOptions()).toEqual([{ value: EVERY_PROJECT, label: 'All Projects' }]);
  });
});

describe('inProject', () => {
  const records = [{ projectFullPath: 'a/one' }, { projectFullPath: 'b/two' }, { projectFullPath: 'a/one' }];

  it('leaves the records of the project selected', () => {
    expect(inProject(records, 'a/one')).toEqual([{ projectFullPath: 'a/one' }, { projectFullPath: 'a/one' }]);
  });

  it('leaves every record while no filter at all is selected', () => {
    expect(inProject(records, EVERY_PROJECT)).toBe(records);
  });

  it('leaves nothing for a project none of them is in', () => {
    expect(inProject(records, 'c/three')).toEqual([]);
  });
});
