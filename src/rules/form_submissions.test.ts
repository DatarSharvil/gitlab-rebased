import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, sourcesOf } from './tree';

const MIDDLEWARE = 'src/service/middleware.ts';

const ASKING_THE_PASSWORD = ['src/service/operator/operating.ts', 'src/service/pages/unlock.astro'];

const CHECKS_THE_PASSWORD = /\badmits\s*\(/;

const CHECKS_THE_ORIGIN = /\bfromThisOrigin\s*\(/;

/** A form as a server reads one. `new FormData()` builds a body instead, and is a different letter. */
const READS_A_FORM = /\bformData\s*\(\s*\)/;

const middleware = (): string => readFileSync(join(ROOT, MIDDLEWARE), 'utf8');

const readingAForm = () => sourcesOf('service').filter(({ source }) => READS_A_FORM.test(source));

const FORMS_ASK_THE_PASSWORD =
  'The origin check in the middleware refuses a cross-origin write only where it carries a cookie, so any site can post a form to a route that acts without one. The gate’s and the operator’s ask for the gate’s password, checked with admits, which such a site would have to know already. A form route that asks for none: post it as JSON instead, which a browser will not send cross-site without a preflight this service answers nowhere.';

describe('a form the service is posted', () => {
  it('asks for the gate’s password, the origin check refusing only a post that carries a cookie', () => {
    expect(
      readingAForm().map(({ name }) => name),
      FORMS_ASK_THE_PASSWORD,
    ).toEqual(ASKING_THE_PASSWORD);
    expect(
      readingAForm()
        .filter(({ source }) => !CHECKS_THE_PASSWORD.test(source))
        .map(({ name }) => name),
      FORMS_ASK_THE_PASSWORD,
    ).toEqual([]);
  });

  it('is refused from another origin by the middleware, Astro’s own check being off', () => {
    expect(
      middleware(),
      `${MIDDLEWARE} no longer calls fromThisOrigin. Astro’s checkOrigin is off because @astrojs/node builds the request URL from the socket and ignores x-forwarded-proto, so behind Runway url.origin is http:// while the browser sends Origin: https:// and every form post is refused. That leaves fromThisOrigin, which compares hosts rather than schemes, as the only thing refusing a cross-origin write that carries a cookie: call it after the gate and answer 403 where it returns false.`,
    ).toMatch(CHECKS_THE_ORIGIN);
  });

  it.each([
    ['a form read off an Astro request', READS_A_FORM, 'const sent = await Astro.request.formData();', true],
    ['one read off a plain request', READS_A_FORM, 'const sent = await request.formData();', true],
    ['not a body built to be sent', READS_A_FORM, 'const body = new FormData();', false],
    ['not a name that merely ends in one', READS_A_FORM, 'const parsed = await readFormData();', false],
    ['the password checked', CHECKS_THE_PASSWORD, 'if (await admits(password, given)) {', true],
    ['not the check merely imported', CHECKS_THE_PASSWORD, "import { admits } from '../gating/gate';", false],
    ['the origin checked', CHECKS_THE_ORIGIN, '    if (!fromThisOrigin(request)) return refused(403);', true],
    [
      'not the check merely imported',
      CHECKS_THE_ORIGIN,
      "import { fromThisOrigin } from './writing/admitting';",
      false,
    ],
  ])('finds %s', (_case, pattern, line, expected) => {
    expect(pattern.test(line)).toBe(expected);
  });
});
