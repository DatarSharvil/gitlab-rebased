import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, scripts } from './tree';

/** Read by line: no YAML parser is a dependency. */
const jobOf = (name: string): string => {
  const lines = readFileSync(join(ROOT, '.gitlab-ci.yml'), 'utf8').split('\n');
  const start = lines.indexOf(`${name}:`);
  if (start < 0) return '';
  const end = lines.findIndex((line, at) => at > start && /^\S/.test(line));

  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
};

const artifactsOf = (job: string): string => /^ {2}artifacts:\n((?: {4,}.*\n?)*)/m.exec(job)?.[1] ?? '';

const pathsOf = (artifacts: string): string[] => {
  const block = /^ {4}paths:\n((?: {6}- .*\n?)*)/m.exec(artifacts)?.[1] ?? '';

  return [...block.matchAll(/^ {6}- ['"]?([^'"\n]+?)['"]?\s*$/gm)].map(([, path]) => path);
};

/** GitLab links a path only if the job's artifact metadata holds it, as no variable or slashless directory is. */
const HIDDEN_FROM_THE_MERGE_REQUEST = /\$|(?:^|\/)[^./]+$/;

const storybookOutput = (): string => `${/\s-o\s+(\S+)/.exec(scripts()['storybook:build'])?.[1]}/`;

describe('the previews a merge request links to', () => {
  const artifacts = artifactsOf(jobOf('build'));

  it('keeps the Storybook and the sample-data site the build job makes', () => {
    expect(pathsOf(artifacts)).toEqual(expect.arrayContaining(['public/', storybookOutput()]));
  });

  it('names them on the merge request page, so a designer opens them with nothing installed', () => {
    expect(artifacts, 'the build job must set artifacts:expose_as').toMatch(/^ {4}expose_as: '[^']+'$/m);
  });

  it('keeps every path one GitLab links, it hiding one with a variable or a directory without its trailing /', () => {
    expect(pathsOf(artifacts).filter((path) => HIDDEN_FROM_THE_MERGE_REQUEST.test(path))).toEqual([]);
  });

  it.each([
    ['a variable', '$CI_PROJECT_DIR/public/', true],
    ['a directory without its trailing /', 'tmp/storybook', true],
    ['a directory', 'tmp/storybook/', false],
    ['a directory behind ./', './public/', false],
    ['a file', 'public/index.html', false],
  ])('finds %s', (_case, path, expected) => {
    expect(HIDDEN_FROM_THE_MERGE_REQUEST.test(path)).toBe(expected);
  });
});
