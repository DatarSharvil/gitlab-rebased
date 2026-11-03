import { describe, expect, it } from 'vitest';
import { extensionOf } from '~/shared/fileExtension';
import { LANGUAGES, languageOf } from './languages';

describe('the language table', () => {
  it('keys every row the way the parser spells it', () => {
    const extensions = LANGUAGES.flatMap((language) => language.extensions);

    expect(extensions).toEqual(extensions.map((extension) => extensionOf(`file${extension}`)));
  });
});

describe('languageOf', () => {
  it('names a mapped extension', () => {
    expect(languageOf('.ts')).toEqual({ name: 'TypeScript', color: '#3178c6' });
  });

  it('keeps an unmapped extension as its own label, drawn apart from the languages', () => {
    expect(languageOf('.rake')).toEqual({ name: 'rake', color: '#808080' });
    expect(languageOf('.astro')).toEqual({ name: 'astro', color: '#808080' });
    expect(languageOf('.c++')).toEqual({ name: 'c++', color: '#808080' });
  });

  it('labels the empty extension, which is what a file with no extension buckets under', () => {
    expect(languageOf('').name).toBe('Other');
  });

  it('refuses an extension that could be read as markup', () => {
    expect(languageOf('.<img src=a onerror=alert(1)>').name).toBe('Other');
    expect(languageOf('.a"b').name).toBe('Other');
    expect(languageOf(".a'b").name).toBe('Other');
    expect(languageOf('.a&b').name).toBe('Other');
  });
});
