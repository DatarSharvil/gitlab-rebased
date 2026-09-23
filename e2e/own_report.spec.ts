import { expect, test } from '@playwright/test';
import { openStore } from '~/service/serving/store';
import { accountIn } from '~/service/serving/viewing';
import { LEGACY, SESSION } from '~/service/session/jar';
import { accountToken, instanceUrl, REVOKED_PATH } from './instance';
import { privateRecordsPublishedBy } from './page_source';
import { type Account, aSession, signedIn } from './signed_in';
import { aSeededReport, storedAs } from './stored_reports';

const THE_SUBJECT = { account: 8_100_001, username: 'rebased-own-figures' };
const SOMEBODY_ELSE = { account: 8_100_002, username: 'rebased-someone-else' };

/** Far longer than any run of this. */
const AN_HOUR_MS = 60 * 60 * 1000;

const signedInAs = async (who: Account): Promise<{ cookie: string }> => ({
  cookie: (await aSession(who, AN_HOUR_MS)).cookie,
});

let year = '';

test.beforeAll(async () => {
  const seeded = await aSeededReport();
  year = seeded.year;

  for (const { account, username } of [THE_SUBJECT, SOMEBODY_ELSE]) {
    await storedAs(seeded, {
      account,
      username,
      years: [year],
      provenance: { instanceUrl: instanceUrl(), gatheredAt: seeded.provenance.gatheredAt, tokenOwner: 'subject' },
    });
  }
});

test.describe('a subject’s own figures', () => {
  const cells = [
    { of: 'signed out, on their own page', viewer: undefined, subject: THE_SUBJECT, own: false },
    { of: 'signed out, on somebody else’s', viewer: undefined, subject: SOMEBODY_ELSE, own: false },
    { of: 'signed in, on somebody else’s page', viewer: THE_SUBJECT, subject: SOMEBODY_ELSE, own: false },
    { of: 'signed in as the subject, on their own page', viewer: THE_SUBJECT, subject: THE_SUBJECT, own: true },
  ];

  for (const { of, viewer, subject, own } of cells) {
    test(`is ${of}`, async ({ request }) => {
      const response = await request.get(`/${subject.username}/${year}`, {
        headers: viewer === undefined ? {} : await signedInAs(viewer),
      });
      const source = await response.text();

      expect(response.status()).toBe(200);
      expect(privateRecordsPublishedBy(source).length > 0).toBe(own);
      expect(source.includes('does not include private work')).toBe(!own);
    });
  }

  test('is not shown for a report gathered from another instance than the one they signed in to', async ({
    request,
  }) => {
    const store = openStore();
    const every = await Promise.all((await store.list()).map(({ username, year: of }) => store.find(username, of)));
    const held = every.find(
      (candidate) => candidate !== undefined && candidate.provenance.instanceUrl !== instanceUrl(),
    );
    await store.close();

    if (held === undefined) throw new Error('the store holds no report gathered anywhere else');
    const response = await request.get(`/${held.username}/${held.year}`, {
      headers: await signedInAs({ account: accountIn(held.subjectId) ?? 0, username: held.username }),
    });

    expect(held.provenance.instanceUrl).not.toBe(instanceUrl());
    expect(privateRecordsPublishedBy(await response.text())).toEqual([]);
  });

  test('is not shown to a cookie that claims the subject rather than referring to a session', async ({ request }) => {
    const forged = `${SESSION}=${encodeURIComponent(
      JSON.stringify({ accessToken: accountToken(THE_SUBJECT.account, THE_SUBJECT.username), id: THE_SUBJECT.account }),
    )}`;
    const response = await request.get(`/${THE_SUBJECT.username}/${year}`, { headers: { cookie: forged } });

    expect(privateRecordsPublishedBy(await response.text())).toEqual([]);
  });

  test('is gone from the page when the reader signs out, the token having been handed back', async ({
    page,
    context,
    request,
    baseURL,
  }) => {
    await signedIn(context, baseURL ?? '', THE_SUBJECT, AN_HOUR_MS);

    await page.goto(`/${THE_SUBJECT.username}/${year}`);
    await expect(page.getByText('does not include private work')).toBeHidden();

    await page.getByRole('button', { name: `Signed in as @${THE_SUBJECT.username}` }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();

    await expect(page.getByText('does not include private work')).toBeVisible();
    await expect
      .poll(async () => (await (await request.get(`${instanceUrl()}${REVOKED_PATH}`)).json()).revoked)
      .toContain(accountToken(THE_SUBJECT.account, THE_SUBJECT.username));
  });

  test('is still shown to a reader signed in before sessions, whose old cookie is swapped for one', async ({
    page,
    context,
    baseURL,
  }) => {
    const before = { accessToken: accountToken(THE_SUBJECT.account, THE_SUBJECT.username), expiresAt: Date.now() + AN_HOUR_MS }; // biome-ignore format: one value a line
    await context.addCookies([{ name: LEGACY, value: encodeURIComponent(JSON.stringify(before)), url: baseURL ?? '' }]);

    await page.goto(`/${THE_SUBJECT.username}/${year}`);

    await expect(page.getByText('does not include private work')).toBeHidden();
    expect(privateRecordsPublishedBy(await page.content()).length).toBeGreaterThan(0);
    expect((await context.cookies()).map(({ name, httpOnly }) => [name, httpOnly])).toEqual([[SESSION, true]]);
  });

  test('is served as a page a cache may not hand to the next reader', async ({ request }) => {
    const theirs = await request.get(`/${THE_SUBJECT.username}/${year}`, { headers: await signedInAs(THE_SUBJECT) });
    const anyone = await request.get(`/${THE_SUBJECT.username}/${year}`);

    expect(theirs.headers().vary).toBe('cookie');
    expect(theirs.headers()['cache-control']).toBe('private, no-store');
    expect(anyone.headers().vary).toBe('cookie');
    expect(anyone.headers()['cache-control']).toContain('public');
  });
});
