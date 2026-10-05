import { expect, test } from './forwarded';
import { instanceUrl } from './instance';
import { aSession } from './signed_in';
import { aSeededReport, storedAs } from './stored_reports';

const THE_SUBJECT = { account: 8_100_001, username: 'rebased-own-figures' };

const AN_HOUR_MS = 60 * 60 * 1000;

let year = '';

test.beforeAll(async () => {
  const seeded = await aSeededReport();
  year = seeded.year;

  await storedAs(seeded, {
    ...THE_SUBJECT,
    years: [year],
    provenance: { instanceUrl: instanceUrl(), gatheredAt: seeded.provenance.gatheredAt },
  });
});

test('a subject signed in is served their own page as a stranger is', async ({ request }) => {
  const address = `/${THE_SUBJECT.username}/${year}`;
  const theirs = await request.get(address, { headers: { cookie: (await aSession(THE_SUBJECT, AN_HOUR_MS)).cookie } });
  const anyone = await request.get(address);

  expect(theirs.status()).toBe(200);
  expect(await theirs.text()).toBe(await anyone.text());
  expect(theirs.headers()['cache-control']).toBe(anyone.headers()['cache-control']);
});
