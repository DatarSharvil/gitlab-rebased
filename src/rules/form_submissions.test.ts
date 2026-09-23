import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, sourcesOf } from './tree';

const SERVICE_CONFIG = 'astro.config.service.ts';

/** The one route a browser posts a form to, and the only thing the gate is unlocked by. */
const THE_GATE = 'src/service/pages/unlock.astro';

const TURNS_THE_CHECK_OFF = /\bcheckOrigin\s*:\s*false\b/;

/** A form as a server reads one. `new FormData()` builds a body instead, and is a different letter. */
const READS_A_FORM = /\bformData\s*\(\s*\)/;

const config = (): string => readFileSync(join(ROOT, SERVICE_CONFIG), 'utf8');

const readingAForm = (): string[] =>
  sourcesOf('service')
    .filter(({ source }) => READS_A_FORM.test(source))
    .map(({ name }) => name);

describe('a form the service is posted', () => {
  it('is the gate’s alone, there being no cross-origin check left to refuse a second', () => {
    expect(
      readingAForm(),
      'Astro’s cross-origin check is off for the whole service build, so SameSite=Lax and a password an attacker would have to already know are the whole of what stands behind this one. A second form route would have neither: post it as JSON, which a browser will not send cross-site without a preflight this service answers nowhere, or read the forwarded scheme yourself and turn the check back on.',
    ).toEqual([THE_GATE]);
  });

  it('is checked by nobody, the check being one a TLS-terminating proxy makes refuse every form', () => {
    expect(
      config(),
      '@astrojs/node builds the request URL from the socket alone and ignores x-forwarded-proto, so behind Runway url.origin is http:// while the browser sends Origin: https://. Astro compares the two with ===, so the check does not fail open, it refuses every form post in production while passing locally. Turning it back on means reading the forwarded scheme first — and then the rule above is free to go.',
    ).toMatch(TURNS_THE_CHECK_OFF);
  });

  it.each([
    ['a form read off an Astro request', READS_A_FORM, 'const sent = await Astro.request.formData();', true],
    ['one read off a plain request', READS_A_FORM, 'const sent = await request.formData();', true],
    ['not a body built to be sent', READS_A_FORM, 'const body = new FormData();', false],
    ['not a name that merely ends in one', READS_A_FORM, 'const parsed = await readFormData();', false],
    ['the check turned off', TURNS_THE_CHECK_OFF, '  security: { checkOrigin: false },', true],
    ['not one left on', TURNS_THE_CHECK_OFF, '  security: { checkOrigin: true },', false],
  ])('finds %s', (_case, pattern, line, expected) => {
    expect(pattern.test(line)).toBe(expected);
  });
});
