import { describe, expect, it } from 'vitest';
import { CORPUS_INSTANCE, CORPUS_YEAR, publicCorpus, publishedCorpus } from '~/cli/published_data_double';
import { SESSION } from '../session/jar';
import { anInstance } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { GATHERED } from '../testing/storeDouble';
import { aRationing } from './rationing';
import { composed, type Mode } from './sides';
import { accountIn } from './viewing';

const NOW = new Date(`${CORPUS_YEAR}-06-01T00:00:00Z`);

const { id: subjectId, username, joinedAt } = publicCorpus.user_info;
const year = String(CORPUS_YEAR);

const ADDRESS = `https://rebased.example.com/${username}/${year}`;

const MODES: readonly Mode[] = ['off', 'browser gather'];

const THE_SUBJECT = { id: accountIn(subjectId), username, name: 'The Subject', created_at: joinedAt };

const servedBy = (mode: Mode, signedIn = THE_SUBJECT) => {
  const store = aStore({ subjectId, username, year, provenance: GATHERED, report: publicCorpus });
  const sides = composed(mode, {
    store,
    application: { instanceUrl: CORPUS_INSTANCE, clientId: 'an-application-id' },
    send: anInstance({ user: { body: signedIn } }).send,
    now: NOW.getTime(),
    rationing: aRationing(),
  });
  const held = { accessToken: 'the-subjects-token', expiresAt: NOW.getTime() + 60_000 };
  const aSession = async () => `${SESSION}=${await store.open(held, NOW.getTime())}`;

  return { store, sides, aSession };
};

describe.each(MODES)('the service, with the browser gather %s', (mode) => {
  it('serves the stored report', async () => {
    const { sides } = servedBy(mode);

    expect((await sides.reading.reportAt({ subject: username, year }, NOW))?.report).toEqual(publicCorpus);
  });

  it('offers a gather where the browser gather is on', () => {
    expect(servedBy(mode).sides.sending.offersAGather).toBe(mode === 'browser gather');
  });
});

describe('the service, with the browser gather off', () => {
  it('accepts no sent report', async () => {
    expect((await servedBy('off').sides.sending.accept(new Request(ADDRESS, { method: 'POST' }))).status).toBe(404);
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
    posting({ kind: 'public report', instanceUrl: CORPUS_INSTANCE, year, report }, cookie);

  it('accepts a public report from the session of its subject', async () => {
    const { sides, store, aSession } = servedBy('browser gather');

    const answer = await sides.sending.accept(sending(publicCorpus, await aSession()));

    expect(answer.status).toBe(200);
    expect((await store.find(username, year))?.provenance.gatheredAt).toBe(NOW.toISOString());
  });

  it.each([
    ['with no session', publicCorpus, undefined, 401],
    ['carrying private work', publishedCorpus, THE_SUBJECT, 422],
    ['about another account', publicCorpus, { ...THE_SUBJECT, id: 4242, username: 'somebody-else' }, 403],
  ])('refuses a report %s', async (_case, report, signedIn, status) => {
    const { sides, aSession } = servedBy('browser gather', signedIn);

    const answer = await sides.sending.accept(sending(report, signedIn && (await aSession())));

    expect(answer.status).toBe(status);
  });

  it('refuses private work sent apart from a report, as it refuses any body it cannot read', async () => {
    const { sides, store, aSession } = servedBy('browser gather');
    const part = { kind: 'private part', year, account: THE_SUBJECT.id, part: { issues: {} } };

    const answer = await sides.sending.accept(posting(part, await aSession()));

    expect(answer.status).toBe(400);
    expect((await store.find(username, year))?.provenance).toEqual(GATHERED);
  });
});
