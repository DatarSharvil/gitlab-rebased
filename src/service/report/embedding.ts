import { shareCardAssets } from '~/web/components/rebased/renderShareCard';
import type { ShareCardAssets } from '~/web/components/rebased/shareCard';
import { type ShareCardSources, shareCardFigures } from '~/web/figures/shareCard';
import { type Answering, type Arrived, answerFor, askedFor, siteOf } from './answering';
import { embedSvg, noCardSvg } from './embeds';

let assets: Promise<ShareCardAssets> | undefined;

const theAssets = () => {
  assets ??= shareCardAssets();
  return assets;
};

const SVG = 'image/svg+xml';

export const CARD_HEADER = 'rebased-card';

export const embedded = async (
  arrived: Arrived,
  subject: string,
  rest: string,
  answering: Answering & { assets?: ShareCardAssets } = {},
): Promise<Response> => {
  if (askedFor(rest).embed === undefined) return new Response(null, { status: 404 });
  const answer = await answerFor(arrived, subject, rest, answering);
  const fonts = answering.assets ?? (await theAssets());

  if (answer.kind === 'elsewhere') return new Response(null, { status: 302, headers: { location: answer.at } });
  if (answer.kind === 'unchanged') return new Response(null, { status: 304, headers: answer.headers });
  if (answer.kind !== 'embed') {
    answer.headers.set('content-type', SVG);
    answer.headers.set(CARD_HEADER, 'none');
    // GitLab's image proxy, go-camo, answers any 404 with text, which a README draws as a broken image.
    return new Response(noCardSvg(fonts, new URL(siteOf(arrived)).host), { headers: answer.headers });
  }
  const cards = answer.served.map(({ data, year, provenance }) =>
    shareCardFigures(data as ShareCardSources, year, provenance.instanceUrl),
  );

  answer.headers.set('content-type', SVG);
  return new Response(embedSvg(answer.embed, cards, fonts), { headers: answer.headers });
};
