import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

// The CLI is not ruled on here: it takes the instance as a flag and defaults it to gitlab.com,
// which is correct there.
const HARDCODED_HOST = /\bgitlab\.com\b/g;

// The one link on the site that is about this project rather than the reader's instance.
const ALLOWED = new Set(['src/web/components/Footer.astro']);

describe('browser-facing source', () => {
  it('names no instance host, so every link follows the instance the run targeted', () => {
    const offenders = sourcesOf('browser')
      .filter(({ name }) => !ALLOWED.has(name))
      .flatMap(({ name, source }) => [...source.matchAll(HARDCODED_HOST)].map(([found]) => `${name}: ${found}`));

    expect(offenders).toEqual([]);
  });

  // An absence check passes a scan that read nothing, so pin that it read something. The one file
  // allowed to name the host doubles as the pin that this would have reported it.
  it('read the web app and what it shares with the CLI to say so', () => {
    const read = sourcesOf('browser');

    expect(read.length).toBeGreaterThan(50);
    expect(read.find(({ name }) => ALLOWED.has(name))?.source).toMatch(HARDCODED_HOST);
  });
});
