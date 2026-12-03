import type { APIContext } from 'astro';
import { usernameKey } from '~/shared/usernames';
import { CARD_SVG, SHARE_CARD } from '~/web/components/sitePages';
import { theStoreHealth } from '../logging/health';
import { type Arrived, askedFor } from '../report/answering';
import type { Seen, Store } from '../serving/store';
import { type Signing, sessionOf } from '../session/signing';

const PREVIEWERS: Readonly<Record<string, RegExp>> = {
  slack: /Slackbot-LinkExpanding|Slack-ImgProxy/i,
  facebook: /facebookexternalhit|facebookcatalog/i,
  linkedin: /LinkedInBot/i,
  x: /Twitterbot/i,
  discord: /Discordbot/i,
  whatsapp: /WhatsApp/i,
  telegram: /TelegramBot/i,
  mastodon: /Mastodon/i,
  bluesky: /Bluesky|Cardyb/i,
  teams: /SkypeUriPreview|MicrosoftPreview/i,
};

const A_BOT = /^$|bot|crawl|spider|slurp|scrap|curl|wget|python|java\/|go-http|headless|lighthouse|monitor/i;

const CAMPAIGNS = new Set(['linkedin', 'x', 'bluesky', 'mastodon', 'slack', 'email', 'blog', 'gitlab', 'share']);

const REFERRERS: Readonly<Record<string, RegExp>> = {
  linkedin: /(^|\.)(linkedin\.com|lnkd\.in)$/,
  x: /(^|\.)(x\.com|twitter\.com|t\.co)$/,
  bluesky: /(^|\.)bsky\.app$/,
  slack: /(^|\.)slack\.com$/,
  gitlab: /(^|\.)gitlab\.(com|io)$/,
  search: /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.brave\.com|ecosia\.org|kagi\.com|yahoo\.com)$/,
};

const nameOf = (names: Readonly<Record<string, RegExp>>, text: string): string | undefined =>
  Object.keys(names).find((name) => names[name].test(text));

const sourceOf = ({ url, headers }: Arrived): string => {
  const campaign = url.searchParams.get('utm_source')?.toLowerCase();

  if (campaign !== undefined) return CAMPAIGNS.has(campaign) ? campaign : 'unrecognised';
  const referrer = headers.get('referer');

  if (!referrer) return 'none';
  if (!URL.canParse(referrer)) return 'other';
  const { host } = new URL(referrer);

  return host === (headers.get('host') ?? url.host) ? 'internal' : (nameOf(REFERRERS, host) ?? 'other');
};

export const whatItCounts = (arrived: Arrived, { card, own }: { card: boolean; own: boolean }): Seen => {
  const agent = arrived.headers.get('user-agent') ?? '';
  const platform = nameOf(PREVIEWERS, agent);

  if (platform !== undefined) return { measure: card ? 'card_fetch' : 'unfurl', class: platform };
  if (A_BOT.test(agent)) return { measure: 'bot', class: '' };
  if (own) return { measure: 'own_visit', class: '' };
  return { source: sourceOf(arrived) };
};

export interface Counting extends Signing {
  readonly store: Pick<Store, 'count'>;
}

const PAGE = '/[subject]/[...year]';

const CARDS = new Set([`/[subject]/[year]/${SHARE_CARD}`, `/[subject]/[year]/${CARD_SVG}`]);

const COUNTED = new Set([200, 304]);

type Answered = Pick<APIContext, 'request' | 'url' | 'routePattern' | 'params'>;

export const countedVisit = async (
  { request, url, routePattern, params }: Answered,
  status: number,
  countingNow: () => Counting,
): Promise<void> => {
  const card = CARDS.has(routePattern);
  const { subject } = params;
  const { year } = askedFor(params.year);

  if (!COUNTED.has(status) || (!card && routePattern !== PAGE) || subject === undefined || year === undefined) return;
  try {
    const counting = countingNow();
    const { store, now = Date.now() } = counting;
    const session = await sessionOf(request, counting);

    if (session === 'unanswered') return;
    const own = session !== undefined && usernameKey(session.looking.viewer.username) === usernameKey(subject);
    const day = new Date(now).toISOString().slice(0, 10);

    await store.count({ subject, year, day }, whatItCounts({ url, headers: request.headers }, { card, own }));
    theStoreHealth.answered();
  } catch (cause) {
    theStoreHealth.failed(cause);
  }
};
