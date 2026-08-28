import { describe, expect, it } from 'vitest';
import { languageName } from './utils';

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
