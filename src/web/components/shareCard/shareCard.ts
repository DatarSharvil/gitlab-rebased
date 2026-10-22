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

const div = (style: Style, children?: CardNode['props']['children']): CardNode => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
});

const BRAND_GRADIENT = 'linear-gradient(45deg, #6666c4 0%, #fc6d26 100%)';
const STRONG = '#28272d';
const SUBTLE = '#626168';
const LONG_USERNAME = 20;
const COMPACT_FROM = 10_000;

const gradientText = (fontSize: number, children: string): CardNode =>
  div(
    {
      fontSize,
      backgroundImage: BRAND_GRADIENT,
      backgroundClip: 'text',
      '-webkit-background-clip': 'text',
      color: 'transparent',
    },
    children,
  );

export const shareCardCount = (value: number): string =>
  value < COMPACT_FROM
    ? value.toLocaleString('en-US')
    : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

export const shareCardHours = (hours: number | null): string => {
  if (hours === null) return '–';
  if (hours < 48) return `${hours}h`;
  return `${shareCardCount(Math.round(hours / 24))}d`;
};

const stat = (value: string, label: string): CardNode =>
  div({ flexDirection: 'column', flex: 1, minWidth: 0 }, [
    div({ fontSize: 60, color: STRONG, lineHeight: 1 }, value),
    div({ fontSize: 24, color: SUBTLE, marginTop: 12 }, label),
  ]);

export const shareCard = (figures: ShareCardFigures): CardNode =>
  div(
    {
      width: '100%',
      height: '100%',
      backgroundColor: '#ffffff',
      backgroundImage: 'linear-gradient(45deg, rgba(102, 102, 196, 0.1) 0%, rgba(252, 109, 38, 0.1) 100%)',
      fontWeight: 900,
    },
    // satori sizes the root without its padding, so the padding sits on the one element inside it.
    div({ flexGrow: 1, flexDirection: 'column', justifyContent: 'space-between', padding: 72 }, [
      div({ flexDirection: 'column' }, [
        gradientText(32, `GitLab Rebased ${figures.year}`),
        div(
          {
            fontSize: figures.username.length > LONG_USERNAME ? 48 : 72,
            color: STRONG,
            marginTop: 16,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          },
          `@${figures.username}`,
        ),
        ...(figures.archetype ? [gradientText(64, figures.archetype)] : []),
      ]),
      div({ gap: 32 }, [
        stat(shareCardCount(figures.mergeRequests), 'Merge requests'),
        stat(shareCardCount(figures.reviews), 'Reviews'),
        stat(shareCardCount(figures.comments), 'Comments'),
        stat(shareCardCount(figures.longestStreakDays), 'Day streak'),
        stat(shareCardHours(figures.averageMergeHours), 'Avg. to merge'),
      ]),
    ]),
  );

export const shareCardSvg = (figures: ShareCardFigures, font: ArrayBuffer): Promise<string> =>
  satori(shareCard(figures), {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    fonts: [{ name: 'GitLab Sans', data: font, weight: 900, style: 'normal' }],
  });
