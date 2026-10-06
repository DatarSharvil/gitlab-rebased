import { openPrivateWork } from '~/service/private/work';
import { expect, test } from './forwarded';
import { instanceUrl } from './instance';
import { aSession } from './signed_in';
import { aSeededReport, storedAs } from './stored_reports';

const THE_SUBJECT = { account: 8_100_001, username: 'rebased-own-figures' };

const AN_HOUR_MS = 60 * 60 * 1000;

const PUBLIC_ONLY = 'does not include private work';

let year = '';

test.beforeAll(async () => {
  const seeded = await aSeededReport();
  const privateWork = openPrivateWork();
  year = seeded.year;

  await storedAs(seeded, {
    ...THE_SUBJECT,
    years: [year],
    provenance: { instanceUrl: instanceUrl(), gatheredAt: seeded.provenance.gatheredAt },
  });
  try {
    await privateWork.save({ account: THE_SUBJECT.account, year, part: { run_capabilities: { privateWork: true } } });
  } finally {
    await privateWork.close();
  }
});

test('a subject signed in is served their own page as a stranger is, but joined on the private side', async ({
  request,
}, { project }) => {
  const joining = project.name === 'private side';
  const address = `/${THE_SUBJECT.username}/${year}`;
  const theirs = await request.get(address, { headers: { cookie: (await aSession(THE_SUBJECT, AN_HOUR_MS)).cookie } });
  const anyone = await request.get(address);

  expect(theirs.status()).toBe(200);
  expect(await anyone.text()).toContain(PUBLIC_ONLY);
  expect((await theirs.text()).includes(PUBLIC_ONLY)).toBe(!joining);
  expect(theirs.headers()['cache-control']).toBe(joining ? 'private, no-store' : anyone.headers()['cache-control']);
});
