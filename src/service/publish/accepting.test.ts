import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { narrowed } from '~/cli/narrowing';
import { publishedCorpus } from '~/cli/published_data_double';
import { theMeters } from '../metrics/meters';
import type { Store } from '../serving/store';
import { accountIn, type Viewing } from '../serving/viewing';
import { THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { scraped } from '../testing/scraped';
import { writtenLines } from '../testing/stdout';
import { type Answer, accepted } from './accepting';

const YEAR = '2026';

/** The subject of the corpus, as the instance it was gathered from would answer for that account. */
const THE_ACCOUNT = accountIn(publishedCorpus.user_info.id) ?? 0;
const THE_NAME = publishedCorpus.user_info.username;

const sending = (over: Partial<Viewing['viewer']> = {}): Viewing => ({
  instanceUrl: THE_INSTANCE.instanceUrl,
  viewer: { id: THE_ACCOUNT, username: THE_NAME, name: 'The Subject', avatarUrl: null, webUrl: null, ...over },
});

const sent = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  instanceUrl: THE_INSTANCE.instanceUrl,
  year: YEAR,
  report: publishedCorpus,
  ...over,
});

/** A body with a field left out rather than spelled as nothing, which is what JSON puts on a wire. */
const sentWithout = (left: string): Record<string, unknown> =>
  Object.fromEntries(Object.entries(sent()).filter(([field]) => field !== left));

/** Named for what a case does with it: a store of its own, holding nothing yet. */
const holding = (): Store => aStore();

/** What the sender was told: the address it is served at, or why it is not. */
const said = ({ body }: Answer): string => ('refused' in body ? body.refused : body.url);

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

afterEach(() => vi.restoreAllMocks());

describe('a report sent to the service', () => {
  it('is stored, and answers with the address it is served at', async () => {
    const store = holding();

    const answer = await accepted(sent(), sending(), store);

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({ url: `/${THE_NAME}/${YEAR}` });
    expect((await store.find(THE_NAME, YEAR))?.report).toEqual(publishedCorpus);
  });

  it('is stored with what the service can vouch for about the run, rather than what it was told', async () => {
    const store = holding();

    await accepted(sent(), sending(), store, Date.parse('2027-03-04T05:06:07.000Z'));

    expect((await store.find(THE_NAME, YEAR))?.provenance).toEqual({
      instanceUrl: THE_INSTANCE.instanceUrl,
      gatheredAt: '2027-03-04T05:06:07.000Z',
      tokenOwner: 'subject',
    });
  });

  it('is stored as gathered by a token that was not the subject’s where it holds no private work', async () => {
    const store = holding();

    await accepted(sent({ report: narrowed(publishedCorpus) }), sending(), store);

    expect((await store.find(THE_NAME, YEAR))?.provenance.tokenOwner).toBe('other');
  });

  // Keyed on the subject and the year, so sending it again is that row rather than a second one.
  it('replaces the year it is of, a finished year still being gatherable again', async () => {
    const store = holding();

    await accepted(sent(), sending(), store);
    await accepted(sent(), sending(), store);

    expect(await store.list()).toHaveLength(1);
  });
});

describe('a report the service refuses', () => {
  it('is one sent by nobody the instance answered for, and nothing is stored', async () => {
    const store = holding();

    const answer = await accepted(sent(), undefined, store);

    expect(answer.status).toBe(401);
    expect(said(answer)).toContain('credential');
    expect(await store.list()).toEqual([]);
  });

  it.each([
    ['nothing at all', undefined, 'not an object'],
    ['something that is not a request body', 'a report, honest', 'not an object'],
    ['no report at all', sentWithout('report'), 'report'],
    ['no year, which no published file carries', sentWithout('year'), 'year'],
    ['a year that is not one', sent({ year: 'last' }), 'year'],
    ['no instance, an account number being one instance’s own', sentWithout('instanceUrl'), 'instanceUrl'],
  ])('is one carrying %s, named by the field', async (_case, body, named) => {
    const store = holding();

    const answer = await accepted(body, sending(), store);

    expect(answer.status).toBe(400);
    expect(said(answer)).toContain(named);
    expect(await store.list()).toEqual([]);
  });

  it('is one carrying a field this service has never heard of, named without its value', async () => {
    const secret = 'a-private-project-path';

    const answer = await accepted(sent({ gatheredAt: secret }), sending(), holding());

    expect(answer.status).toBe(400);
    expect(said(answer)).toContain('gatheredAt');
    expect(said(answer)).not.toContain(secret);
  });

  it('is one gathered from another instance than the service answers for', async () => {
    const answer = await accepted(sent({ instanceUrl: 'https://gitlab.elsewhere.example' }), sending(), holding());

    expect(answer.status).toBe(409);
    expect(said(answer)).toContain('instance');
  });

  it('is one the schemas catch against itself, which is a buggy sender and not a hostile one, named by field path', async () => {
    const wrong = { ...publishedCorpus, issues: { ...publishedCorpus.issues, publicIssues: [{}] } };

    const answer = await accepted(sent({ report: wrong }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('issues.json: publicIssues');
  });

  it('is one whose report is not one, named by every file it is short of', async () => {
    const answer = await accepted(sent({ report: null }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('user_info.json');
    expect(said(answer)).toContain('network_graph.json');
  });

  it('is one short of a file, the report being every file or none', async () => {
    const { epics, ...short } = publishedCorpus;

    const answer = await accepted(sent({ report: short }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('epics.json');
    expect(epics).toBeDefined();
  });

  it('is one whose refusal quotes no value out of the report it rejected', async () => {
    const secret = 'a-private-project-path';

    const answer = await accepted(sent({ report: { ...publishedCorpus, user_info: [secret] } }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).not.toContain(secret);
  });

  // The stable id and never the username in the payload: an account number cannot change hands.
  it('is one about an account the sender is not', async () => {
    const store = holding();

    const answer = await accepted(sent(), sending({ id: THE_ACCOUNT + 1 }), store);

    expect(answer.status).toBe(403);
    expect(said(answer)).toContain('subject');
    expect(await store.list()).toEqual([]);
  });

  it('is one claiming an account name the sender does not hold', async () => {
    const store = holding();

    const answer = await accepted(sent(), sending({ username: `not-${THE_NAME}` }), store);

    expect(answer.status).toBe(403);
    expect(await store.list()).toEqual([]);
  });

  it('is not one claiming that name in another case', async () => {
    const answer = await accepted(sent(), sending({ username: THE_NAME.toUpperCase() }), holding());

    expect(answer.status).toBe(200);
  });
});

describe('what a sent report writes down', () => {
  const naming = new RegExp(`${THE_NAME}|${publishedCorpus.user_info.id}`);

  it('is one line for a report it accepted: the year and whose token gathered it, and nobody named', async () => {
    await accepted(sent(), sending(), holding());

    expect(written).toEqual([
      expect.objectContaining({ severity: 'INFO', message: 'Report accepted', year: YEAR, token_owner: 'subject' }),
    ]);
    expect(JSON.stringify(written)).not.toMatch(naming);
  });

  it.each([
    ['no credential', sent(), undefined],
    ['unreadable', sentWithout('year'), sending()],
    ['another instance', sent({ instanceUrl: 'https://gitlab.elsewhere.example' }), sending()],
    ['failed checks', sent({ report: { ...publishedCorpus, user_info: ['a-private-project-path'] } }), sending()],
    ['another account', sent(), sending({ id: THE_ACCOUNT + 1 })],
    ['another name', sent(), sending({ username: `not-${THE_NAME}` })],
  ] as const)('is one line for a report refused as %s, naming only why', async (reason, body, sender) => {
    await accepted(body, sender, holding());

    expect(written).toEqual([expect.objectContaining({ severity: 'INFO', message: 'Report refused', reason })]);
    expect(JSON.stringify(written)).not.toMatch(naming);
    expect(JSON.stringify(written)).not.toContain('a-private-project-path');
  });
});

describe('what a sent report is counted as', () => {
  const counted = (outcome: string) => scraped(theMeters, `rebased_reports_sent_total{outcome="${outcome}"}`);

  it('is accepted, where it was stored', async () => {
    const before = await counted('accepted');

    await accepted(sent(), sending(), holding());

    expect(await counted('accepted')).toBe(before + 1);
  });

  it.each([
    ['no credential', sent(), undefined],
    ['failed checks', sent({ report: { ...publishedCorpus, user_info: ['a-private-project-path'] } }), sending()],
    ['another account', sent(), sending({ id: THE_ACCOUNT + 1 })],
  ] as const)('is the reason it was refused, where it was refused as %s', async (reason, body, sender) => {
    const [before, acceptedBefore] = [await counted(reason), await counted('accepted')];

    await accepted(body, sender, holding());

    expect(await counted(reason)).toBe(before + 1);
    expect(await counted('accepted')).toBe(acceptedBefore);
  });
});
