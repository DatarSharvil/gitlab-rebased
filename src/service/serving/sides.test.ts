import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CORPUS_INSTANCE, CORPUS_YEAR, publicCorpus, publishedCorpus } from '~/cli/published_data_double';
import { SESSION } from '../session/jar';
import { anInstance } from '../testing/authorisationDouble';
import { aPrivateWork } from '../testing/memoryPrivateWork';
import { aStore } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { GATHERED } from '../testing/storeDouble';
import { privateWorkIn } from './provenance';
import { aRationing } from './rationing';
import { composed, type Mode } from './sides';
import { accountIn } from './viewing';

const NOW = new Date(`${CORPUS_YEAR}-06-01T00:00:00Z`);

const { id: subjectId, username, joinedAt } = publicCorpus.user_info;
const year = String(CORPUS_YEAR);

const ADDRESS = `https://rebased.example.com/${username}/${year}`;

const MODES: Record<string, Mode> = {
  'with both switches off': {},
  'with the browser gather on': { browserGather: true },
  'with the private side on': { privateSide: true },
};

const THE_SUBJECT = { id: accountIn(subjectId), username, name: 'The Subject', created_at: joinedAt };

const SOMEBODY_ELSE = { ...THE_SUBJECT, id: 4242, username: 'somebody-else' };

const THEIR_PRIVATE_PART: unknown = {
  run_capabilities: { privateWork: true },
  issues: { privateIssues: publishedCorpus.issues.privateIssues },
};

const THEIR_WHOLE_YEAR = {
  ...publicCorpus,
  run_capabilities: { ...publicCorpus.run_capabilities, privateWork: true },
  issues: { ...publicCorpus.issues, privateIssues: publishedCorpus.issues.privateIssues },
};

const THEIR_RUN = { ...GATHERED, instanceUrl: CORPUS_INSTANCE };

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

afterEach(() => vi.restoreAllMocks());

const servedBy = (mode: Mode, signedIn = THE_SUBJECT, instanceUrl = CORPUS_INSTANCE, part = THEIR_PRIVATE_PART) => {
  const store = aStore({ subjectId, username, year, provenance: THEIR_RUN, report: publicCorpus });
  const privateWork = aPrivateWork({ account: THE_SUBJECT.id ?? 0, year, part });
  const sides = composed(mode, {
    store,
    privateWork,
    application: { instanceUrl, clientId: 'an-application-id' },
    send: anInstance({ user: { body: signedIn } }).send,
    now: NOW.getTime(),
    rationing: aRationing(),
  });
  const held = { accessToken: 'the-subjects-token', expiresAt: NOW.getTime() + 60_000 };
  const aSession = async () => `${SESSION}=${await store.open(held, NOW.getTime())}`;

  return { store, privateWork, sides, aSession };
};

const readingBy = async (mode: Mode, signedIn?: typeof THE_SUBJECT, instanceUrl?: string, part?: unknown) => {
  const { sides, aSession } = servedBy(mode, signedIn, instanceUrl, part);
  const headers: HeadersInit = signedIn ? { cookie: await aSession() } : {};

  return sides.reading.reportAt({ subject: username, year }, new Request(ADDRESS, { headers }), NOW);
};

describe.each(Object.entries(MODES))('the service, %s', (_mode, mode) => {
  it('serves a stranger the stored report, and the subject on the private side alone its join, never kept', async () => {
    const [anyone, theirs] = [await readingBy(mode), await readingBy(mode, THE_SUBJECT)];

    expect(anyone?.report).toEqual(publicCorpus);
    expect(theirs?.report).toEqual(mode.privateSide ? THEIR_WHOLE_YEAR : publicCorpus);
    expect(theirs?.caching).toBe(mode.privateSide ? 'private, no-store' : anyone?.caching);
  });

  it('serves the subject’s account on another instance the stored report, kept as a stranger’s is', async () => {
    const [anyone, elsewhere] = [
      await readingBy(mode),
      await readingBy(mode, THE_SUBJECT, 'https://gitlab.example.org'),
    ];

    expect(elsewhere?.report).toEqual(publicCorpus);
    expect(elsewhere?.caching).toBe(anyone?.caching);
  });

  it('serves a private record to the subject’s own reading on the private side, and to no other', async () => {
    const readers = { 'a stranger': undefined, 'somebody else': SOMEBODY_ELSE, 'the subject': THE_SUBJECT };
    const carrying = [];

    for (const [reader, signedIn] of Object.entries(readers)) {
      const served = await readingBy(mode, signedIn);

      if (served !== undefined && privateWorkIn(served.report).length > 0) carrying.push(reader);
    }

    expect(carrying).toEqual(mode.privateSide ? ['the subject'] : []);
  });

  it('gathers in the tab what the side that is on accepts', () => {
    const gathers = mode.privateSide ? 'private part' : mode.browserGather ? 'public report' : undefined;

    expect(servedBy(mode).sides.sending.gathers).toBe(gathers);
  });
});

describe('the subject’s own page, with the private side on', () => {
  it('is the stored report where their private part no longer joins onto it, which one line says, naming nobody', async () => {
    const aChangeToARecordSinceGone = { issues: { publicIssues: [{ id: 'gid://gitlab/Issue/999999' }] } };

    const served = await readingBy({ privateSide: true }, THE_SUBJECT, undefined, aChangeToARecordSinceGone);

    expect([served?.report, served?.caching]).toEqual([publicCorpus, 'private, no-store']);
    expect(written).toEqual([expect.objectContaining({ message: 'Private part not joined', year })]);
    expect(JSON.stringify(written)).not.toMatch(new RegExp(`${username}|${subjectId}|999999`));
  });
});

describe('the service, with both switches off', () => {
  it('accepts no sent report', async () => {
    expect((await servedBy({}).sides.sending.accept(new Request(ADDRESS, { method: 'POST' }))).status).toBe(404);
  });
});

const posted = (sent: Record<string, unknown>, cookie?: string): Request => {
  const body = JSON.stringify(sent);

  return new Request('https://rebased.example.com/publish', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': String(body.length), ...(cookie && { cookie }) },
    body,
  });
};

describe('the service, with the browser gather on', () => {
  const sending = (report: unknown, cookie?: string): Request =>
    posted({ kind: 'public report', instanceUrl: CORPUS_INSTANCE, year, report }, cookie);

  it('accepts a public report from the session of its subject', async () => {
    const { sides, store, aSession } = servedBy({ browserGather: true });

    const answer = await sides.sending.accept(sending(publicCorpus, await aSession()));

    expect(answer.status).toBe(200);
    expect((await store.find(username, year))?.provenance.gatheredAt).toBe(NOW.toISOString());
  });

  it.each([
    ['with no session', publicCorpus, undefined, 401],
    ['carrying private work', publishedCorpus, THE_SUBJECT, 422],
    ['about another account', publicCorpus, { ...THE_SUBJECT, id: 4242, username: 'somebody-else' }, 403],
  ])('refuses a report %s', async (_case, report, signedIn, status) => {
    const { sides, aSession } = servedBy({ browserGather: true }, signedIn);

    const answer = await sides.sending.accept(sending(report, signedIn && (await aSession())));

    expect(answer.status).toBe(status);
  });
});

describe('a private part sent to the service, with the private side on', () => {
  const [aPrivateIssue] = publishedCorpus.issues.privateIssues;
  const aNewPublicIssue = { ...publicCorpus.issues.publicIssues[0], id: 'gid://gitlab/Issue/999999' };
  const sending = (part: unknown, cookie?: string): Request =>
    posted({ kind: 'private part', year, account: THE_SUBJECT.id, part }, cookie);

  it('accepts a private part from the session of its subject, and keeps it for their own page', async () => {
    const { sides, privateWork, aSession } = servedBy({ privateSide: true });
    const part = { issues: { privateIssues: [aPrivateIssue] } };

    const answer = await sides.sending.accept(sending(part, await aSession()));

    expect(answer.status).toBe(200);
    expect(await privateWork.find(THE_SUBJECT.id ?? 0, year)).toEqual(part);
    expect(written).toEqual([expect.objectContaining({ message: 'Private part accepted', year })]);
  });

  it.each([
    ['with no session', THEIR_PRIVATE_PART, undefined, 401, 'Sign in', 'no credential'],
    ['about another account', THEIR_PRIVATE_PART, SOMEBODY_ELSE, 403, 'another account', 'another account'],
    ['carrying a public record', { issues: { publicIssues: [aNewPublicIssue] } }, THE_SUBJECT, 422, 'more than private work', 'more than private work'], // biome-ignore format: one case a line
    ['from outside the year', { issues: { privateIssues: [{ ...aPrivateIssue, createdAt: '2019-06-01T00:00:00Z' }] } }, THE_SUBJECT, 422, 'outside its year', 'outside its year'], // biome-ignore format: one case a line
  ])('refuses a part %s, and writes down why', async (_case, part, signedIn, status, why, reason) => {
    const { sides, privateWork, aSession } = servedBy({ privateSide: true }, signedIn);

    const answer = await sides.sending.accept(sending(part, signedIn && (await aSession())));

    expect([answer.status, (await answer.json()).refused]).toEqual([status, expect.stringContaining(why)]);
    expect(await privateWork.find(THE_SUBJECT.id ?? 0, year)).toEqual(THEIR_PRIVATE_PART);
    expect(written).toEqual([expect.objectContaining({ message: 'Private part refused', reason })]);
  });
});
