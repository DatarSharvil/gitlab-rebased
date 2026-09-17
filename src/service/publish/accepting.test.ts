import { afterEach, describe, expect, it } from 'vitest';
import { narrowed } from '~/cli/narrowing';
import { publishedCorpus } from '~/cli/published_data_double';
import type { ReportStore } from '../serving/store';
import { accountIn, type Viewing } from '../serving/viewing';
import { THE_INSTANCE } from '../testing/authorisationDouble';
import { storing } from '../testing/storeDouble';
import { type Answer, accepted } from './accepting';

const YEAR = '2026';

/** The subject of the corpus, as the instance it was gathered from would answer for that account. */
const THE_ACCOUNT = accountIn(publishedCorpus.user_info.id) ?? 0;
const THE_NAME = publishedCorpus.user_info.username;

const sending = (over: Partial<Viewing['viewer']> = {}): Viewing => ({
  instanceUrl: THE_INSTANCE.instanceUrl,
  viewer: { id: THE_ACCOUNT, username: THE_NAME, name: 'The Subject', avatarUrl: null, ...over },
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

const opened: ReportStore[] = [];

const aStore = (): ReportStore => {
  const store = storing();

  opened.push(store);
  return store;
};

afterEach(() => {
  for (const store of opened.splice(0)) store.close();
});

/** What the sender was told: the address it is served at, or why it is not. */
const said = ({ body }: Answer): string => ('refused' in body ? body.refused : body.url);

describe('a report sent to the service', () => {
  it('is stored, and answers with the address it is served at', async () => {
    const store = aStore();

    const answer = await accepted(sent(), sending(), store);

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({ url: `/${THE_NAME}/${YEAR}` });
    expect(store.find(THE_NAME, YEAR)?.report).toEqual(publishedCorpus);
  });

  // The three things no published file says. Two the service knows itself; the third is in the
  // report, because one flag on the run decided both the capability and whose token it held.
  it('is stored with what the service can vouch for about the run, rather than what it was told', async () => {
    const store = aStore();

    await accepted(sent(), sending(), store, Date.parse('2027-03-04T05:06:07.000Z'));

    expect(store.find(THE_NAME, YEAR)?.provenance).toEqual({
      instanceUrl: THE_INSTANCE.instanceUrl,
      gatheredAt: '2027-03-04T05:06:07.000Z',
      tokenOwner: 'subject',
    });
  });

  it('is stored as gathered by a token that was not the subject’s where it holds no private work', async () => {
    const store = aStore();

    await accepted(sent({ report: narrowed(publishedCorpus) }), sending(), store);

    expect(store.find(THE_NAME, YEAR)?.provenance.tokenOwner).toBe('other');
  });

  // Keyed on the subject and the year, so sending it again is that row rather than a second one.
  it('replaces the year it is of, a finished year still being gatherable again', async () => {
    const store = aStore();

    await accepted(sent(), sending(), store);
    await accepted(sent(), sending(), store);

    expect(store.list()).toHaveLength(1);
  });
});

describe('a report the service refuses', () => {
  it('is one sent by nobody the instance answered for, and nothing is stored', async () => {
    const store = aStore();

    const answer = await accepted(sent(), undefined, store);

    expect(answer.status).toBe(401);
    expect(said(answer)).toContain('credential');
    expect(store.list()).toEqual([]);
  });

  it.each([
    ['nothing at all', undefined, 'not an object'],
    ['something that is not a request body', 'a report, honest', 'not an object'],
    ['no report at all', sentWithout('report'), 'report'],
    ['no year, which no published file carries', sentWithout('year'), 'year'],
    ['a year that is not one', sent({ year: 'last' }), 'year'],
    ['no instance, an account number being one instance’s own', sentWithout('instanceUrl'), 'instanceUrl'],
  ])('is one carrying %s, named by the field', async (_case, body, named) => {
    const store = aStore();

    const answer = await accepted(body, sending(), store);

    expect(answer.status).toBe(400);
    expect(said(answer)).toContain(named);
    expect(store.list()).toEqual([]);
  });

  // The envelope is strict, so a sender relying on a field this deployment has never heard of is
  // told rather than having it dropped in silence. The field is named; whatever was in it is not.
  it('is one carrying a field this service has never heard of, named without its value', async () => {
    const secret = 'a-private-project-path';

    const answer = await accepted(sent({ gatheredAt: secret }), sending(), aStore());

    expect(answer.status).toBe(400);
    expect(said(answer)).toContain('gatheredAt');
    expect(said(answer)).not.toContain(secret);
  });

  // Account numbers are an instance's own, so the id in a report gathered elsewhere is not the
  // account this service was answered about — whatever the two numbers happen to be.
  it('is one gathered from another instance than the service answers for', async () => {
    const answer = await accepted(sent({ instanceUrl: 'https://gitlab.elsewhere.example' }), sending(), aStore());

    expect(answer.status).toBe(409);
    expect(said(answer)).toContain('instance');
  });

  // The same gate a page's data goes through, on the way in as well as on the way out: a report the
  // service could not render fails the request that would have stored it.
  it('is one that does not match the schemas the site is built from, named by field path', async () => {
    const wrong = { ...publishedCorpus, issues: { ...publishedCorpus.issues, publicIssues: [{}] } };

    const answer = await accepted(sent({ report: wrong }), sending(), aStore());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('issues.json: publicIssues');
  });

  // The envelope reads the report unopened, so something in that field that is not a report at all
  // is the gate's answer rather than the envelope's — and the gate names every file it wanted.
  it('is one whose report is not one, named by every file it is short of', async () => {
    const answer = await accepted(sent({ report: null }), sending(), aStore());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('user_info.json');
    expect(said(answer)).toContain('network_graph.json');
  });

  it('is one short of a file, the report being every file or none', async () => {
    const { epics, ...short } = publishedCorpus;

    const answer = await accepted(sent({ report: short }), sending(), aStore());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('epics.json');
    expect(epics).toBeDefined();
  });

  // The refusal lands wherever the sender's output goes, which for the command line is a job log on
  // a project designed to be forked into a public one.
  it('is one whose refusal quotes no value out of the report it rejected', async () => {
    const secret = 'a-private-project-path';

    const answer = await accepted(sent({ report: { ...publishedCorpus, user_info: [secret] } }), sending(), aStore());

    expect(answer.status).toBe(422);
    expect(said(answer)).not.toContain(secret);
  });

  // The stable id and never the username in the payload: an account number cannot change hands.
  it('is one about an account the sender is not', async () => {
    const store = aStore();

    const answer = await accepted(sent(), sending({ id: THE_ACCOUNT + 1 }), store);

    expect(answer.status).toBe(403);
    expect(said(answer)).toContain('subject');
    expect(store.list()).toEqual([]);
  });

  // A row is found by the username and the page redirects to whichever one the report claims, so a
  // report claiming a name its subject does not hold is that name squatted at another's figures.
  it('is one claiming an account name the sender does not hold', async () => {
    const store = aStore();

    const answer = await accepted(sent(), sending({ username: `not-${THE_NAME}` }), store);

    expect(answer.status).toBe(403);
    expect(store.list()).toEqual([]);
  });

  // GitLab resolves a username in any case, and a viewer signs in under the spelling their account
  // has: a difference of case is the same name, not a squatted one.
  it('is not one claiming that name in another case', async () => {
    const answer = await accepted(sent(), sending({ username: THE_NAME.toUpperCase() }), aStore());

    expect(answer.status).toBe(200);
  });
});
