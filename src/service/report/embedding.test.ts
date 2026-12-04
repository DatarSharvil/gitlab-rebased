import { describe, expect, it } from 'vitest';
import { CORPUS_YEAR, publicCorpus as corpus } from '~/cli/published_data_double';
import { shareCardAssets } from '~/web/components/rebased/renderShareCard';
import { publicReport } from '../serving/publicReport';
import { reportsIn } from '../serving/reports';
import { THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { CARD_HEADER, embedded } from './embedding';

const publicCorpus = publicReport(corpus, 'the public corpus');
const SUBJECT = publicCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);
const assets = await shareCardAssets();

const reportsHolding = async (...years: string[]) => {
  const store = aStore();
  const reports = reportsIn(store);
  const provenance = { instanceUrl: THE_INSTANCE.instanceUrl, gatheredAt: '2027-01-01T00:00:00.000Z' };

  for (const year of years) await reports.save(publicCorpus, year, provenance);
  return reports;
};

const asking = async (path: string, rest: string, ...years: string[]) =>
  embedded(
    { url: new URL(`https://rebased.example.com${path}`), headers: new Headers() },
    path.split('/')[1] ?? '',
    rest,
    { reports: await reportsHolding(...years), assets },
  );

describe('an embed’s answer', () => {
  it('is the card as an SVG image, cached as a page is', async () => {
    const answer = await asking(`/${SUBJECT}/strip.svg`, 'strip.svg', YEAR);

    expect(answer.status).toBe(200);
    expect(answer.headers.get(CARD_HEADER)).toBeNull();
    expect(answer.headers.get('content-type')).toBe('image/svg+xml');
    expect(answer.headers.get('cache-control')).toBe('public, max-age=0, s-maxage=3600');
    expect(await answer.text()).toMatch(/^<svg /);
  });

  it('draws the same strip for anybody without a card, saying so in a header, so no proxy breaks it', async () => {
    const answer = await asking(`/${SUBJECT}/badge.svg`, 'badge.svg');

    expect(answer.status).toBe(200);
    expect(answer.headers.get(CARD_HEADER)).toBe('none');
    expect(answer.headers.get('content-type')).toBe('image/svg+xml');
    expect(await answer.text()).toContain('Get your Rebased card at rebased.example.com');
  });

  it.each([
    ['an embed this site does not draw', 'banner.svg'],
    ['every card held, of one year', `${YEAR}/cards.svg`],
  ])('is a 404 for %s, so a mistyped address is not taken for a missing card', async (_case, rest) => {
    const answer = await asking(`/${SUBJECT}/${rest}`, rest, YEAR);

    expect(answer.status).toBe(404);
    expect(answer.headers.get(CARD_HEADER)).toBeNull();
  });

  it('is a redirect to the subject’s own spelling, which a banner fetching it does not follow', async () => {
    const answer = await asking(`/${SUBJECT.toUpperCase()}/${YEAR}/mini.svg`, `${YEAR}/mini.svg`, YEAR);

    expect(answer.status).toBe(302);
    expect(answer.headers.get('location')).toBe(`/${SUBJECT}/${YEAR}/mini.svg`);
  });
});
