import { describe, expect, it } from 'vitest';
import { languageName, pluralize } from './utils';

describe('pluralize', () => {
  it('drops the -s for exactly one', () => {
    expect(pluralize(1, 'private merge request')).toBe('1 private merge request');
    expect(pluralize(1, 'private issue')).toBe('1 private issue');
  });

  it('keeps the -s for none and for many', () => {
    expect(pluralize(0, 'private merge request')).toBe('0 private merge requests');
    expect(pluralize(9, 'private merge request')).toBe('9 private merge requests');
  });
});

describe('languageName', () => {
  it('names a mapped extension', () => {
    expect(languageName('.ts')).toBe('TypeScript');
  });

  it('keeps an unmapped extension as its own label', () => {
    expect(languageName('.rake')).toBe('rake');
    expect(languageName('.astro')).toBe('astro');
    expect(languageName('.c++')).toBe('c++');
  });

  it('keeps the label used for files that have no extension', () => {
    expect(languageName('_no extension')).toBe('no extension');
  });

  it('refuses an extension that could be read as markup', () => {
    expect(languageName('.<img src=a onerror=alert(1)>')).toBe('Other');
    expect(languageName('.a"b')).toBe('Other');
    expect(languageName(".a'b")).toBe('Other');
    expect(languageName('.a&b')).toBe('Other');
  });
});
