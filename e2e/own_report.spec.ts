import { expect, test } from './forwarded';
import { instanceUrl } from './instance';
import { privateRecordsPublishedBy } from './page_source';
import { type Account, aSession } from './signed_in';
import { aSeededReport, storedAs } from './stored_reports';

const THE_SUBJECT = { account: 8_100_001, username: 'rebased-own-figures' };
const SOMEBODY_ELSE = { account: 8_100_002, username: 'rebased-someone-else' };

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
      provenance: { instanceUrl: instanceUrl(), gatheredAt: seeded.provenance.gatheredAt },
    });
  }
});

test.describe('a subject’s own figures', () => {
  const cells = [
    { of: 'signed out, on their own page', viewer: undefined, subject: THE_SUBJECT },
    { of: 'signed in, on somebody else’s page', viewer: THE_SUBJECT, subject: SOMEBODY_ELSE },
    { of: 'signed in as the subject, on their own page', viewer: THE_SUBJECT, subject: THE_SUBJECT },
  ];

  for (const { of, viewer, subject } of cells) {
    test(`are their public work alone, ${of}, the store holding nothing else`, async ({ request }) => {
      const response = await request.get(`/${subject.username}/${year}`, {
        headers: viewer === undefined ? {} : await signedInAs(viewer),
      });
      const source = await response.text();

      expect(response.status()).toBe(200);
      expect(privateRecordsPublishedBy(source)).toEqual([]);
      expect(source).toContain('does not include private work');
    });
  }

  test('is served as a page a cache may not hand to the next reader', async ({ request }) => {
    const theirs = await request.get(`/${THE_SUBJECT.username}/${year}`, { headers: await signedInAs(THE_SUBJECT) });
    const anyone = await request.get(`/${THE_SUBJECT.username}/${year}`);

    expect(theirs.headers().vary).toBe('cookie');
    expect(theirs.headers()['cache-control']).toBe('private, no-store');
    expect(anyone.headers().vary).toBe('cookie');
    expect(anyone.headers()['cache-control']).toContain('public');
  });
});
