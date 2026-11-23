import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

const HARDCODED_HOST = /\bgitlab\.com\b/g;

// About GitLab itself, not the reader's instance: the footer, the contributor link, the tags, the season, the team.
const ALLOWED = new Set([
  'src/web/components/Footer.astro',
  'src/service/index/contributing.ts',
  'src/service/measuring/measurement.ts',
  'src/service/season/reporting.ts',
  'src/service/season/team.ts',
]);

describe('browser-facing source', () => {
  it('names no instance host, so every link follows the instance the run targeted', () => {
    expect(sourcesOf('browser').length).toBeGreaterThan(50);

    const offenders = sourcesOf('browser')
      .filter(({ name }) => !ALLOWED.has(name))
      .flatMap(({ name, source }) => [...source.matchAll(HARDCODED_HOST)].map(([found]) => `${name}: ${found}`));

    expect(
      offenders,
      'every link follows the instance the run targeted; a host named here sends a self-managed reader to gitlab.com.',
    ).toEqual([]);
  });
});
