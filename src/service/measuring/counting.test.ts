import { beforeEach, describe, expect, it } from 'vitest';
import { theStoreHealth } from '../logging/health';
import { aRationing } from '../serving/rationing';
import type { Store } from '../serving/store';
import { SESSION } from '../session/jar';
import { A_USER, anInstance, THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { report } from '../testing/storeContract';
import { type Counting, countedVisit, whatItCounts } from './counting';

const HERE = 'https://rebased.example.com';

const A_BROWSER = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'; // biome-ignore format: one agent a line

const arriving = (headers: Record<string, string> = {}, at = '/alice/2026') => ({
  url: new URL(`${HERE}${at}`),
  headers: new Headers({ host: 'rebased.example.com', 'user-agent': A_BROWSER, ...headers }),
});

describe('what a request to a page counts as', () => {
  it.each([
    ['Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)', 'slack'],
    ['facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'facebook'],
    ['LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)', 'linkedin'],
    ['Twitterbot/1.0', 'x'],
    ['Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)', 'discord'],
  ])('counts %s as the platform it previews for, %s, never as a visit', (agent, platform) => {
    expect(whatItCounts(arriving({ 'user-agent': agent }), { card: false, own: false })).toEqual({
      measure: 'unfurl',
      class: platform,
    });
    expect(whatItCounts(arriving({ 'user-agent': agent }), { card: true, own: true })).toEqual({
      measure: 'card_fetch',
      class: platform,
    });
  });

  it.each([
    ['a search crawler', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
    ['a command line', 'curl/8.7.1'],
    ['nothing', ''],
  ])('counts a request from %s as a bot', (_case, agent) => {
    expect(whatItCounts(arriving({ 'user-agent': agent }), { card: false, own: true })).toEqual({
      measure: 'bot',
      class: '',
    });
  });

  it.each([
    ['a campaign agreed', { referer: 'https://www.google.com/' }, '?utm_source=LinkedIn&utm_term=a1', 'linkedin'],
    ['a campaign nobody agreed, never its value', {}, '?utm_source=alice-in-a-dm', 'unrecognised'],
    ['LinkedIn', { referer: 'https://www.linkedin.com/' }, '', 'linkedin'],
    ['X', { referer: 'https://t.co/' }, '', 'x'],
    ['Bluesky', { referer: 'https://bsky.app/' }, '', 'bluesky'],
    ['Slack', { referer: 'https://app.slack.com/' }, '', 'slack'],
    ['GitLab', { referer: 'https://gitlab.com/' }, '', 'gitlab'],
    ['a search engine', { referer: 'https://www.google.co.uk/' }, '', 'search'],
    ['a page here', { referer: `${HERE}/bob/2026` }, '', 'internal'],
    ['a site it has no class for', { referer: 'https://forum.example/thread/42' }, '', 'other'],
    ['nowhere it was told of', {}, '', 'none'],
  ])('counts a visit by somebody else from %s by where it came from', (_case, headers, query, source) => {
    expect(whatItCounts(arriving(headers, `/alice/2026${query}`), { card: false, own: false })).toEqual({ source });
  });
});

describe('counting a request once it is answered', () => {
  const NOW = Date.parse('2027-01-02T03:04:05.000Z');
  const PAGE = '/[subject]/[...year]';
  const CARD = '/[subject]/[year]/rebased.png';

  let store: Store;

  beforeEach(() => {
    store = aStore(report({ username: A_USER.username }));
    writtenLines();
    theStoreHealth.answered();
  });

  const counting = (over: Partial<Counting> = {}): Counting => ({
    application: THE_INSTANCE,
    sessions: store,
    store,
    send: anInstance().send,
    rationing: aRationing(),
    now: NOW,
    ...over,
  });

  const answered = (
    status: number,
    { route = PAGE, year = '2026/dashboard', cookie = '' } = {},
    countingNow = () => counting(),
  ) => {
    const { url, headers } = arriving(cookie === '' ? {} : { cookie }, `/${A_USER.username}/2026`);
    const context = { request: new Request(url, { headers }), url, routePattern: route, params: { subject: A_USER.username, year } }; // biome-ignore format: one context a line

    return countedVisit(context, status, countingNow);
  };

  it.each([
    ['a page', PAGE, '2026/dashboard', 200],
    ['a page the reader holds unchanged', PAGE, '2026', 304],
    ['a preview image', CARD, '2026', 200],
  ])('counts a visit to %s against its year, on the day it arrived', async (_case, route, year, status) => {
    await answered(status, { route, year });

    expect((await store.counted()).visits).toEqual([
      { subjectId: report().subjectId, year: '2026', day: '2027-01-02', source: 'none', count: 1 },
    ]);
  });

  it.each([
    ['missing', PAGE, '2026', 404],
    ['to another route', '/years', '2026', 200],
    ['for an embed of a year', '/[subject]/[year]/[embed].svg', '2026', 200],
    ['for an embed of the newest year', '/[subject]/[embed].svg', undefined, 200],
  ])('counts nothing of a request %s', async (_case, route, year, status) => {
    await answered(status, { route, year });

    expect(await store.counted()).toEqual({ visits: [], daily: [] });
  });

  it('counts a visit by the subject signed in as their own', async () => {
    const reference = await store.open({ accessToken: 'an-access-token', expiresAt: NOW + 3_600_000 });

    await answered(200, { cookie: `${SESSION}=${reference}` });

    expect(await store.counted()).toEqual({
      visits: [],
      daily: [{ day: '2027-01-02', measure: 'own_visit', class: '', count: 1 }],
    });
  });

  it('counts nothing where the instance does not say who is signed in, it being maybe the subject', async () => {
    const reference = await store.open({ accessToken: 'an-access-token', expiresAt: NOW + 3_600_000 });

    await answered(200, { cookie: `${SESSION}=${reference}` }, () => counting({ send: anInstance({ tokenInfo: { status: 503 } }).send })); // biome-ignore format: one answer a line

    expect(await store.counted()).toEqual({ visits: [], daily: [] });
  });

  it.each([
    ['could not count', () => counting({ store: { count: () => Promise.reject(new Error('No store at localhost')) } })],
    ['could not be opened', (): Counting => { throw new Error('No REBASED_DATABASE_URL'); }], // biome-ignore format: one case a line
  ])('writes a store that %s as the store stopping, and fails nothing else', async (_case, countingNow) => {
    const written = writtenLines();

    await expect(answered(200, {}, countingNow)).resolves.toBeUndefined();

    expect(written).toEqual([expect.objectContaining({ message: 'Store stopped answering' })]);
  });
});
