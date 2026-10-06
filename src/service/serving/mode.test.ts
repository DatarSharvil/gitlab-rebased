import { describe, expect, it } from 'vitest';
import { CORPUS_INSTANCE, CORPUS_YEAR, publicCorpus, publishedCorpus } from '~/cli/published_data_double';
import { SESSION } from '../session/jar';
import { anInstance } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { GATHERED } from '../testing/storeDouble';
import { sendingIn } from './mode';
import { aRationing } from './rationing';
import { accountIn } from './viewing';

const NOW = new Date(`${CORPUS_YEAR}-06-01T00:00:00Z`);

const { id: subjectId, username, joinedAt } = publicCorpus.user_info;
const year = String(CORPUS_YEAR);

const ADDRESS = `https://rebased.example.com/${username}/${year}`;

const SWITCHED: readonly [string, boolean][] = [
  ['off', false],
  ['on', true],
];

const THE_SUBJECT = { id: accountIn(subjectId), username, name: 'The Subject', created_at: joinedAt };

const wiredFor = (inTheBrowser: boolean, signedIn = THE_SUBJECT) => {
  const store = aStore({ subjectId, username, year, provenance: GATHERED, report: publicCorpus });
  const accepting = sendingIn(inTheBrowser, {
    store,
    application: { instanceUrl: CORPUS_INSTANCE, clientId: 'an-application-id' },
    send: anInstance({ user: { body: signedIn } }).send,
    now: NOW.getTime(),
    rationing: aRationing(),
  });
  const held = { accessToken: 'the-subjects-token', expiresAt: NOW.getTime() + 60_000 };
  const aSession = async () => `${SESSION}=${await store.open(held, NOW.getTime())}`;

  return { store, accepting, aSession };
};

describe.each(SWITCHED)('the service, with the browser gather %s', (_switched, inTheBrowser) => {
  it('offers a gather where the browser gather is on', () => {
    expect(wiredFor(inTheBrowser).accepting.offersAGather).toBe(inTheBrowser);
  });
});

describe('the service, with the browser gather off', () => {
  it('accepts no sent report', async () => {
    expect((await wiredFor(false).accepting.accept(new Request(ADDRESS, { method: 'POST' }))).status).toBe(404);
  });
});

describe('the service, with the browser gather on', () => {
  const posting = (sent: unknown, cookie?: string): Request => {
    const body = JSON.stringify(sent);

    return new Request('https://rebased.example.com/publish', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': String(body.length), ...(cookie && { cookie }) },
      body,
    });
  };

  const sending = (report: unknown, cookie?: string): Request =>
    posting({ instanceUrl: CORPUS_INSTANCE, year, report }, cookie);

  it('accepts a public report from the session of its subject', async () => {
    const { accepting, store, aSession } = wiredFor(true);

    const answer = await accepting.accept(sending(publicCorpus, await aSession()));

    expect(answer.status).toBe(200);
    expect((await store.find(username, year))?.provenance.gatheredAt).toBe(NOW.toISOString());
  });

  it.each([
    ['with no session', publicCorpus, undefined, 401],
    ['carrying private work', publishedCorpus, THE_SUBJECT, 422],
    ['about another account', publicCorpus, { ...THE_SUBJECT, id: 4242, username: 'somebody-else' }, 403],
  ])('refuses a report %s', async (_case, report, signedIn, status) => {
    const { accepting, aSession } = wiredFor(true, signedIn);

    const answer = await accepting.accept(sending(report, signedIn && (await aSession())));

    expect(answer.status).toBe(status);
  });

  it('refuses private work sent apart from a report, as it refuses any body it cannot read', async () => {
    const { accepting, store, aSession } = wiredFor(true);
    const part = { kind: 'private part', year, account: THE_SUBJECT.id, part: { issues: {} } };

    const answer = await accepting.accept(posting(part, await aSession()));

    expect(answer.status).toBe(400);
    expect((await store.find(username, year))?.provenance).toEqual(GATHERED);
  });
});
