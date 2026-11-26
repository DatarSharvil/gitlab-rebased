// Ported from kit 2026-11-08: the bento, the record and the card's picker (game.js 1278-1289).
import { MONTHS, peakOf } from '../../../components/months';
import { TOP_CONTRIBUTOR_LEVEL } from '../../../figures/achievements';
import { gateHeat } from '../gateField';
import { clamp } from '../kitPalette';
import { type EndCard, labelsOf, type StatKey } from './endCard';

export interface Tile {
  key?: StatKey;
  label: string;
  value?: number | string;
  size?: 'l' | 'm' | 'fill' | 'wide' | 'broad' | 'full';
  months?: { heights: number[]; peak: number };
  ratio: number;
  heat: string;
}

interface Weighed extends Omit<Tile, 'ratio' | 'heat'> {
  weight: number;
}

export interface BentoInputs {
  card: EndCard;
  duo: number;
  got?: number;
  collectibles: number;
}

const COLUMNS = 5;

const MONTHS_CELLS = 3;

const CELLS_BEFORE_THE_SMALL_TILES = 4 + 2 + MONTHS_CELLS;

const LAST_TILE: Record<number, Tile['size']> = { 2: 'fill', 3: 'wide', 4: 'broad', 5: 'full' };

const monthsTile = (monthly: EndCard['monthly']): Tile | undefined => {
  const peak = monthly && peakOf(monthly.counts);
  if (!monthly || !peak) return undefined;
  return {
    label: `${monthly.of} by month · peak ${MONTHS[peak.month]}`,
    months: {
      heights: monthly.counts.map((value) => Math.max(6, Math.round((value / peak.merged) * 100))),
      peak: peak.month,
    },
    ratio: 0.5,
    heat: gateHeat(0.5),
  };
};

export const bento = ({ card, duo, got, collectibles }: BentoInputs): Tile[] => {
  const { mrs, reviews, contrib, days, projects, people, comments, approvals, issues, contributorLevel } = card.stats;
  const max = Math.max(mrs, reviews, contrib / 4, days, people * 3, comments / 4, approvals, issues, duo, 1);
  const every: Weighed[] = [
    { key: 'mrs', label: 'changes merged', value: mrs, weight: mrs },
    { key: 'reviews', label: 'reviews given', value: reviews, weight: reviews },
    { key: 'contrib', label: 'contributions', value: contrib, weight: contrib / 4 },
    { key: 'days', label: 'days live', value: days, weight: days },
    { key: 'projects', label: 'projects', value: projects, weight: people * 3 },
    { key: 'people', label: labelsOf(card).people, value: people, weight: people * 3 },
    { key: 'comments', label: 'comments', value: comments, weight: comments / 4 },
    { key: 'approvals', label: 'approvals given', value: approvals, weight: approvals },
    { key: 'issues', label: 'issues opened', value: issues, weight: issues },
    ...(contributorLevel === undefined
      ? []
      : [
          {
            key: 'contributorLevel',
            label: 'contributor level',
            value: contributorLevel,
            weight: (contributorLevel / TOP_CONTRIBUTOR_LEVEL) * max,
          } satisfies Weighed,
        ]),
    { label: 'through Duo', value: duo, weight: duo },
    ...(got === undefined
      ? []
      : [{ label: 'artifacts', value: `${got}/${collectibles}`, weight: (got / Math.max(1, collectibles)) * max }]),
  ];
  const tiles = every.filter(({ value }) => value !== 0 && !String(value).startsWith('0/'));
  const ranked = tiles.slice().sort((a, b) => b.weight - a.weight);
  const [large, medium] = ranked;
  if (large) large.size = 'l';
  if (medium) medium.size = 'm';
  const months = monthsTile(card.monthly);
  const weighed = ({ weight, ...tile }: Weighed): Tile => {
    const ratio = clamp(weight / max);
    return { ...tile, ratio, heat: gateHeat(0.25 + ratio * 0.75) };
  };
  const rest = tiles.filter((tile) => tile !== large && tile !== medium).map(weighed);
  const before = CELLS_BEFORE_THE_SMALL_TILES - (months ? 0 : MONTHS_CELLS);
  const last = rest.at(-1);
  if (last) last.size = LAST_TILE[COLUMNS - ((before + rest.length - 1) % COLUMNS)];
  return [...[large, medium].flatMap((tile) => (tile ? [weighed(tile)] : [])), ...(months ? [months] : []), ...rest];
};
