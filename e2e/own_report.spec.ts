import { expect, test } from '@playwright/test';
import { AUTHORISATION } from '~/service/authorising/browser';
import { openStore } from '~/service/serving/store';
import { accountIn } from '~/service/serving/viewing';
import { accountToken, instanceUrl, REVOKED_PATH } from './instance';
import { privateRecordsPublishedBy } from './page_source';
import { aSeededReport, storedAs } from './stored_reports';

const THE_SUBJECT = { account: 8_100_001, username: 'rebased-own-figures' };
const SOMEBODY_ELSE = { account: 8_100_002, username: 'rebased-someone-else' };

/** Far enough off that no run of this is near it, and short of what a browser would refuse. */
const EXPIRES_AT = Date.parse('2099-01-01T00:00:00.000Z');

const signedInAs = ({ account, username }: { account: number; username: string }): { cookie: string } => ({
  cookie: `${AUTHORISATION}=${encodeURIComponent(
    JSON.stringify({ accessToken: accountToken(account, username), expiresAt: EXPIRES_AT }),
  )}`,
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
        headers: viewer === undefined ? {} : signedInAs(viewer),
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
    const held = every.find((candidate) => candidate !== undefined && candidate.provenance.instanceUrl !== instanceUrl()); // prettier-ignore
    await store.close();

    if (held === undefined) throw new Error('the store holds no report gathered anywhere else');
    const response = await request.get(`/${held.username}/${held.year}`, {
      headers: signedInAs({ account: accountIn(held.subjectId) ?? 0, username: held.username }),
    });

    expect(held.provenance.instanceUrl).not.toBe(instanceUrl());
    expect(privateRecordsPublishedBy(await response.text())).toEqual([]);
  });

  test('is not shown to a cookie that claims the subject rather than proving it', async ({ request }) => {
    const forged = `${AUTHORISATION}=${encodeURIComponent(
      JSON.stringify({ accessToken: 'not-a-token-any-account-holds', expiresAt: EXPIRES_AT, id: THE_SUBJECT.account }),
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
    const { cookie } = signedInAs(THE_SUBJECT);
    const [name, value] = cookie.split('=');
    await context.addCookies([{ name, value, url: baseURL ?? '' }]);

    await page.goto(`/${THE_SUBJECT.username}/${year}`);
    await expect(page.getByText('does not include private work')).toBeHidden();

    await page.getByRole('button', { name: `Signed in as @${THE_SUBJECT.username}` }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();

    await expect(page.getByText('does not include private work')).toBeVisible();
    await expect
      .poll(async () => (await (await request.get(`${instanceUrl()}${REVOKED_PATH}`)).json()).revoked)
      .toContain(accountToken(THE_SUBJECT.account, THE_SUBJECT.username));
  });

  test('is served as a page a cache may not hand to the next reader', async ({ request }) => {
    const theirs = await request.get(`/${THE_SUBJECT.username}/${year}`, { headers: signedInAs(THE_SUBJECT) });
    const anyone = await request.get(`/${THE_SUBJECT.username}/${year}`);

    expect(theirs.headers().vary).toBe('cookie');
    expect(theirs.headers()['cache-control']).toBe('private, no-store');
    expect(anyone.headers().vary).toBe('cookie');
    expect(anyone.headers()['cache-control']).toContain('public');
  });
});
