import { describe, expect, it } from 'vitest';
import { extensionOf } from '../shared/fileExtension';
import { LANGUAGES, languageName, languageOf } from './languages';

describe('the language table', () => {
  it('names each language once, so no language can carry two colours', () => {
    const names = LANGUAGES.map((language) => language.name);

    expect(names).toEqual([...new Set(names)]);
  });

  it('lets one language claim an extension, so no path has two languages', () => {
    const extensions = LANGUAGES.flatMap((language) => language.extensions);

    expect(extensions).toEqual([...new Set(extensions)]);
  });

  it.each(LANGUAGES)('draws every extension of $name in the one colour $color', ({ name, color, extensions }) => {
    for (const extension of extensions) expect(languageOf(extension)).toEqual({ name, color });
  });

  // `extensionOf` keeps the dot and folds the case, so a key spelled any other way is unreachable.
  it('keys every row the way the parser spells it', () => {
    const extensions = LANGUAGES.flatMap((language) => language.extensions);

    expect(extensions).toEqual(extensions.map((extension) => extensionOf(`file${extension}`)));
  });

  // Three from each of the two tables merged here, none of which the other knew. The union is
  // what was asked for, so dropping either half is a regression a colour test would not catch.
  it.each([
    ['.zig', 'Zig'],
    ['.node', 'Node.js'],
    ['.wasm', 'WebAssembly'],
    ['.svelte', 'Svelte'],
    ['.toml', 'TOML'],
    ['.cjs', 'JavaScript'],
  ])('names %j as %s', (extension, name) => {
    expect(languageName(extension)).toBe(name);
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
    expect(languageName('')).toBe('Other');
  });

  it('refuses an extension that could be read as markup', () => {
    expect(languageName('.<img src=a onerror=alert(1)>')).toBe('Other');
    expect(languageName('.a"b')).toBe('Other');
    expect(languageName(".a'b")).toBe('Other');
    expect(languageName('.a&b')).toBe('Other');
  });
});
