import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

const HARDCODED_HOST = /\bgitlab\.com\b/g;

// About GitLab itself, not the reader's instance: the footer, gitlab.com, the contributor link, tags, team.
const ALLOWED = new Set([
  'src/shared/gitlabCom.ts',
  'src/web/components/Footer.astro',
  'src/service/index/contributing.ts',
  'src/service/measuring/measurement.ts',
  'src/service/season/team.ts',
]);

const ALLOWED_LINKS: Record<string, string> = {
  'src/web/index/game/end/nextContributorLevel.ts': "'https://contributors.gitlab.com'",
  'src/web/index/privateYear.ts': "'https://gitlab.com/gitlab-org/gitlab-rebased/-/blob/main/doc/Fork.md'",
};

const withoutAllowedLink = (name: string, source: string) => {
  const link = ALLOWED_LINKS[name];
  return link ? source.replaceAll(link, '') : source;
};

describe('browser-facing source', () => {
  it('names no instance host, so every link follows the instance the run targeted', () => {
    expect(sourcesOf('browser').length).toBeGreaterThan(50);

    const offenders = sourcesOf('browser')
      .filter(({ name }) => !ALLOWED.has(name))
      .flatMap(({ name, source }) =>
        [...withoutAllowedLink(name, source).matchAll(HARDCODED_HOST)].map(([found]) => `${name}: ${found}`),
      );

    expect(
      offenders,
      'every link follows the instance the run targeted; a host named here sends a self-managed reader to gitlab.com. ' +
        'A link about GitLab itself, never the instance, is an exception: name its file and the quoted link in ALLOWED_LINKS.',
    ).toEqual([]);
  });
});
