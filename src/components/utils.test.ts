import { describe, expect, it } from 'vitest';
import { languageName, pluralize, projectLabel } from './utils';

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

describe('projectLabel', () => {
  const canonical = 'gitlab-org/developer-relations/contributor-success/contributors-gitlab-com';
  const fork = `gitlab-community/${canonical}`;

  it('tells a community fork from the project it forked', () => {
    expect(projectLabel(canonical)).toBe('gitlab-org/…/contributors-gitlab-com');
    expect(projectLabel(fork)).toBe('gitlab-community/…/contributors-gitlab-com');
    expect(projectLabel(canonical)).not.toBe(projectLabel(fork));
  });

  it.each([1, 2, 3, 4])('is what any trailing window of %i segments cannot do', (depth) => {
    const trailing = (path: string) => path.split('/').slice(-depth).join('/');
    expect(trailing(canonical)).toBe(trailing(fork));
  });

  it('leaves a two-segment path whole', () => {
    expect(projectLabel('gitlab-org/gitlab')).toBe('gitlab-org/gitlab');
    expect(projectLabel('acme-infra/metrics-collector')).toBe('acme-infra/metrics-collector');
  });
});
