import { describe, expect, it } from 'vitest';
import { PUBLISHED_FILES, reportFrom, setsMissingFrom } from './published_files';

const everySet = (): [string, unknown][] => PUBLISHED_FILES.map((file) => [file, { of: file }]);

describe('the report a run produced', () => {
  it('is the record sets it wrote, under the names the site reads them by', () => {
    const report = reportFrom(everySet());

    expect(report).toBeDefined();
    expect(Object.keys(report ?? {}).sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  it('is nothing where the run is a set short, so no caller publishes a page of none', () => {
    expect(reportFrom(everySet().slice(1))).toBeUndefined();
  });

  it('is nothing at all for a run that wrote nothing', () => {
    expect(reportFrom([])).toBeUndefined();
  });

  it('leaves out a set the site is not built from, so nothing rides along', () => {
    const report = reportFrom([...everySet(), ['groups', { of: 'groups' }]]);

    expect(report).toBeDefined();
    expect(Object.keys(report ?? {})).not.toContain('groups');
  });

  it('takes the last of two writes under one name, a run rewriting a set having meant to', () => {
    const report = reportFrom([...everySet(), [PUBLISHED_FILES[0], { of: 'again' }]]);

    expect(report?.[PUBLISHED_FILES[0]]).toEqual({ of: 'again' });
  });
});

describe('the record sets a run still owes', () => {
  it('is nothing once it has written them all', () => {
    expect(setsMissingFrom(everySet())).toEqual([]);
  });

  it('names each one it has not, in the order the site reads them', () => {
    expect(setsMissingFrom(everySet().slice(2))).toEqual(PUBLISHED_FILES.slice(0, 2));
  });

  it('names them all for a run that wrote nothing', () => {
    expect(setsMissingFrom([])).toEqual(PUBLISHED_FILES);
  });
});
