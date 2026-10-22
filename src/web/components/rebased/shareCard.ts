import satori from 'satori';
import type { ShareCardFigures } from '../../figures/shareCard';

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;

type Style = Record<string, string | number>;

/** The element tree satori lays out, which is the shape of a React element without React. */
export interface CardNode {
  type: 'div';
  props: { style: Style; children?: string | CardNode | (string | CardNode)[] };
}

/** The fonts the card is set in, read by whichever runtime renders it. */
export interface ShareCardAssets {
  sansRegular: ArrayBuffer;
  sansSemiBold: ArrayBuffer;
  monoRegular: ArrayBuffer;
}

const div = (style: Style, children?: CardNode['props']['children']): CardNode => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
});

// Pajamas' dark-mode values: the card is drawn in dark mode whatever the reader's.
const BACKGROUND = '#18171d';
const HEADING = '#fff';
const SUBTLE = '#c1bfbe';
const ZONE = '#e95f21';
const ON_ZONE = '#18171d';

const PADDING = 56;
const GAP = 64;
const ZONE_SIZE = SHARE_CARD_HEIGHT - PADDING * 2;
const COLUMN_WIDTH = SHARE_CARD_WIDTH - PADDING * 2 - ZONE_SIZE - GAP;
const COMPACT_FROM = 10_000;

const heading = (fontSize: number): Style => ({
  fontFamily: 'GitLab Sans',
  fontWeight: 600,
  fontSize,
  lineHeight: 1.25,
  letterSpacing: fontSize * -0.01,
  color: HEADING,
});

const body = (fontSize: number): Style => ({
  fontFamily: 'GitLab Sans',
  fontWeight: 400,
  fontSize,
  lineHeight: 1.5,
  color: SUBTLE,
});

const eyebrow = (color: string): Style => ({
  fontFamily: 'GitLab Mono',
  fontWeight: 400,
  fontSize: 22,
  lineHeight: 1.5,
  letterSpacing: 2.2,
  color,
});

export const shareCardCount = (value: number): string =>
  value < COMPACT_FROM
    ? value.toLocaleString('en-US')
    : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

export const shareCardDays = (days: number): string => `${shareCardCount(days)} ${days === 1 ? 'day' : 'days'}`;

export const shareCardHours = (hours: number | null): string => {
  if (hours === null) return '–';
  if (hours < 48) return `${hours}h`;
  return shareCardDays(Math.round(hours / 24));
};

const stat = (value: string, label: string): CardNode =>
  div({ flexDirection: 'column', width: '50%', marginTop: 28 }, [div(heading(44), value), div(body(22), label)]);

const zone = (figures: ShareCardFigures): CardNode =>
  div(
    {
      width: ZONE_SIZE,
      height: ZONE_SIZE,
      flexShrink: 0,
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: ZONE,
      borderRadius: 8,
    },
    [
      ...(figures.archetype ? [div({ ...heading(56), color: ON_ZONE }, figures.archetype)] : []),
      div({ ...eyebrow(ON_ZONE), position: 'absolute', left: 32, bottom: 24 }, `GITLAB REBASED ${figures.year}`),
    ],
  );

export const shareCard = (figures: ShareCardFigures): CardNode =>
  div({ width: '100%', height: '100%', backgroundColor: BACKGROUND }, [
    // satori sizes the root without its padding, so the padding sits on the one element inside it.
    div({ flexGrow: 1, padding: PADDING, gap: GAP }, [
      zone(figures),
      div({ flexDirection: 'column', justifyContent: 'flex-end', width: COLUMN_WIDTH }, [
        div(
          { ...heading(44), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
          `@${figures.username}`,
        ),
        ...(figures.archetype ? [div(eyebrow(SUBTLE), figures.archetype.toUpperCase())] : []),
        div({ flexWrap: 'wrap', marginTop: 20 }, [
          stat(shareCardCount(figures.mergeRequests), 'Merge requests'),
          stat(shareCardCount(figures.reviews), 'Reviews'),
          stat(shareCardCount(figures.comments), 'Comments'),
          stat(shareCardDays(figures.longestStreakDays), 'Longest streak'),
          stat(shareCardHours(figures.averageMergeHours), 'Average merge time'),
        ]),
      ]),
    ]),
  ]);

export const shareCardSvg = (figures: ShareCardFigures, assets: ShareCardAssets): Promise<string> =>
  satori(shareCard(figures), {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    fonts: [
      { name: 'GitLab Sans', data: assets.sansRegular, weight: 400, style: 'normal' },
      { name: 'GitLab Sans', data: assets.sansSemiBold, weight: 600, style: 'normal' },
      { name: 'GitLab Mono', data: assets.monoRegular, weight: 400, style: 'normal' },
    ],
  });
