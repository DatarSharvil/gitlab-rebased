import { describe, expect, it } from 'vitest';
import { languageName, pluralize, projectLabels } from './utils';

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

describe('projectLabels', () => {
  const canonical = 'gitlab-org/developer-relations/contributor-success/contributors-gitlab-com';
  const fork = `gitlab-community/${canonical}`;

  it('tells a community fork from the project it forked', () => {
    const labels = projectLabels([canonical, fork]);

    expect(labels.get(canonical)).toBe('gitlab-org/…/contributors-gitlab-com');
    expect(labels.get(fork)).toBe('gitlab-community/…/contributors-gitlab-com');
  });

  it.each([1, 2, 3, 4])('is what any trailing window of %i segments cannot do', (depth) => {
    const trailing = (path: string) => path.split('/').slice(-depth).join('/');
    expect(trailing(canonical)).toBe(trailing(fork));
  });

  it.each([
    [['gitlab-org/gitlab', 'acme-infra/metrics-collector'], 'two segments'],
    [['group-a/team-x/service', 'group-a/team-y/service'], 'three, where the middle is the only difference'],
  ])('leaves %j whole — %s', (paths) => {
    const labels = projectLabels(paths);

    for (const path of paths) expect(labels.get(path)).toBe(path);
  });

  it('falls back to the full path when eliding would render two projects alike', () => {
    const left = 'group-a/team-x/sub/service';
    const right = 'group-a/team-y/sub/service';
    const labels = projectLabels([left, right]);

    expect(labels.get(left)).toBe(left);
    expect(labels.get(right)).toBe(right);
  });

  it('elides the one that is unambiguous even when another in the list collides', () => {
    const left = 'group-a/team-x/sub/service';
    const right = 'group-a/team-y/sub/service';
    const alone = 'group-b/team-z/sub/gateway';
    const labels = projectLabels([left, right, alone]);

    expect(labels.get(alone)).toBe('group-b/…/gateway');
    expect(labels.get(left)).toBe(left);
  });

  it('never gives two projects the same label', () => {
    const paths = [canonical, fork, 'group-a/team-x/sub/service', 'group-a/team-y/sub/service', 'group-a/service'];
    const labels = projectLabels(paths);

    expect(new Set(labels.values()).size).toBe(paths.length);
  });
});
