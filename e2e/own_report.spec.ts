import { expect, test } from '@playwright/test';
import { AUTHORISATION } from '~/service/authorising/browser';
import { openStore, type StoredReport } from '~/service/serving/store';
import { accountIn } from '~/service/serving/viewing';
import { accountToken, instanceUrl, REVOKED_PATH } from './instance';
import { privateRecordsPublishedBy } from './page_source';

/**
 * Whose page it is, and who is looking, are separate facts here: the accounts below are on the
 * instance `e2e/instance_stub.ts` plays, and the reports are gathered from it. The one cell that
 * would be an incident is signed in, on a page about somebody else, so both subjects are real
 * pages and the same cookie is carried to each.
 */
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

/**
 * Written straight into the store rather than through the seed, because what these turn on is the
 * instance a report was gathered from — and every seeded one names the instance the fixtures do.
 * The blob is one of those, re-addressed: which subject a report is about is `user_info`.
 *
 * They join the store the other specs in this project read, so they are whole reports under names
 * nothing else uses: what those specs say about every report the store holds stays true of these
 * two, and the one that takes whichever report comes first wants any of them.
 */
test.beforeAll(() => {
  const store = openStore();

  try {
    const [first] = store.list();

    if (first === undefined) throw new Error('the store holds no report — run `pnpm store:seed` first');
    const held = store.find(first.username, first.year);

    if (held === undefined) throw new Error(`the store lost @${first.username} ${first.year} between two reads`);
    year = first.year;

    for (const { account, username } of [THE_SUBJECT, SOMEBODY_ELSE]) {
      const report = held.report as { user_info: Record<string, unknown> };
      const subjectId = `gid://gitlab/User/${account}`;

      store.save({
        subjectId,
        username,
        year,
        provenance: { instanceUrl: instanceUrl(), gatheredAt: held.provenance.gatheredAt, tokenOwner: 'subject' },
        report: { ...report, user_info: { ...report.user_info, id: subjectId, username } },
      } satisfies StoredReport);
    }
  } finally {
    store.close();
  }
});

test.describe('a subject’s own figures', () => {
  // The four cells. Three of them are the page as anyone reads it; the fourth is somebody's own
  // year, and it is the only one with a private record anywhere in the page source.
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
      // The include-private controls stand down to this notice wherever the run capability is
      // absent, which is what narrowing records. Its presence is the same answer read backwards.
      expect(source.includes('does not include private work')).toBe(!own);
    });
  }

  // An account number is an instance's own, so the subject of a report gathered somewhere else is
  // not the account this service signed anyone in as — whatever the two numbers happen to be.
  test('is not shown for a report gathered from another instance than the one they signed in to', async ({
    request,
  }) => {
    const store = openStore();
    // Asked of the provenance of each rather than of the names: the store also holds what a spec
    // published into it over the wire, and every one of those was gathered from this instance.
    const held = store
      .list()
      .map(({ username, year: of }) => store.find(username, of))
      .find((candidate) => candidate !== undefined && candidate.provenance.instanceUrl !== instanceUrl());
    store.close();

    if (held === undefined) throw new Error('the store holds no report gathered anywhere else');
    const response = await request.get(`/${held.username}/${held.year}`, {
      headers: signedInAs({ account: accountIn(held.subjectId) ?? 0, username: held.username }),
    });

    expect(held.provenance.instanceUrl).not.toBe(instanceUrl());
    expect(privateRecordsPublishedBy(await response.text())).toEqual([]);
  });

  // The cookie is the thing anyone with the console open can rewrite, and it carries a token rather
  // than a name for exactly this reason: whose it is is the instance's answer, not the cookie's.
  test('is not shown to a cookie that claims the subject rather than proving it', async ({ request }) => {
    const forged = `${AUTHORISATION}=${encodeURIComponent(
      JSON.stringify({ accessToken: 'not-a-token-any-account-holds', expiresAt: EXPIRES_AT, id: THE_SUBJECT.account }),
    )}`;
    const response = await request.get(`/${THE_SUBJECT.username}/${year}`, { headers: { cookie: forged } });

    expect(privateRecordsPublishedBy(await response.text())).toEqual([]);
  });

  // Signing out is the browser's doing, and this page is the server's answer to a cookie: without
  // the page being fetched again, a reader who signed out is still looking at their private figures.
  //
  // Fetching it again is a navigation, and a navigation is what ends a document — so the token
  // being handed back has to outlive one. Asked of the instance rather than of the page: nothing
  // reports the requests of a document that has gone, which is why `revokeAuthorisation` sends that
  // one `keepalive` and why a unit test is what holds it to that. This says it arrived.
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

    await page.getByRole('button', { name: 'Sign out' }).click();

    await expect(page.getByText('does not include private work')).toBeVisible();
    await expect
      .poll(async () => (await (await request.get(`${instanceUrl()}${REVOKED_PATH}`)).json()).revoked)
      .toContain(accountToken(THE_SUBJECT.account, THE_SUBJECT.username));
  });

  // Two requests for one address are two pages when one of them carried the subject's cookie, and
  // a cache told none of that hands whichever it saw first to whoever asks next.
  test('is served as a page a cache may not hand to the next reader', async ({ request }) => {
    const theirs = await request.get(`/${THE_SUBJECT.username}/${year}`, { headers: signedInAs(THE_SUBJECT) });
    const anyone = await request.get(`/${THE_SUBJECT.username}/${year}`);

    expect(theirs.headers().vary).toBe('cookie');
    expect(theirs.headers()['cache-control']).toBe('private, no-store');
    expect(anyone.headers().vary).toBe('cookie');
  });
});
