import { extname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extensionOf } from './fileExtension';

const paths = [
  ['src/foo.rb', 'the ordinary case'],
  ['Gemfile', 'a file with no extension at all — the bucket that was counted but never attributed'],
  ['Dockerfile', 'same, and common enough in a real diff to matter'],
  ['.gitignore', 'a dotfile is not an extension'],
  ['src/.env.local', 'a dotfile that does have one'],
  ['x.min.js', 'only the last segment counts'],
  ['y.tar.gz', 'so a double extension reports the second half'],
  ['Dockerfile.ci', 'a suffix on a name that usually has none'],
  ['a/b.c/d', 'a dot in a directory is not the file\u2019s extension'],
  ['foo.', 'a trailing dot is an extension of "."'],
  ['..', 'a directory reference, not a dotfile'],
  ['...', 'but three dots is a filename with an extension'],
  ['a/..', 'the directory reference survives a leading path'],
  ['..a', 'two leading dots and a name'],
  ['a...b', 'runs of dots collapse to the last one'],
  ['x/.hidden', 'a dotfile below a directory'],
  ['a/b/', 'a trailing slash leaves no basename'],
  ['', 'the empty path'],
] as const;

describe('extensionOf', () => {
  it.each(paths)('cuts %j where node extname does — %s', (path) => {
    expect(extensionOf(path)).toBe(extname(path).toLowerCase());
  });

  it.each([['Gemfile'], ['Dockerfile'], ['.gitignore'], ['LICENSE']])(
    'reports %j as the empty extension, which is a bucket key and not a sentinel',
    (path) => {
      expect(extensionOf(path)).toBe('');
    },
  );

  it.each([
    ['src/Foo.TS', 'src/foo.ts'],
    ['README.MD', 'readme.md'],
    ['Rakefile.RB', 'rakefile.rb'],
  ])('buckets %j with %j, because case is not a language', (shouted, quiet) => {
    expect(extensionOf(shouted)).toBe(extensionOf(quiet));
  });

  it('folds the case of the extension and nothing else', () => {
    expect(extensionOf('SRC/Foo.TS')).toBe('.ts');
  });
});
