// Ported from kit 2026-11-08: the bento, the record and the card's picker (game.js 1278-1289).
import { MONTHS, peakOf } from '../../../components/months';
import { TOP_CONTRIBUTOR_LEVEL } from '../../../figures/achievements';
import { gateHeat } from '../gateField';
import { clamp } from '../kitPalette';
import type { EndCard, StatKey } from './endCard';

export interface Tile {
  key?: StatKey;
  label: string;
  value?: number | string;
  size?: 'l' | 'm' | 'fill' | 'full';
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

const SMALL_TILES_FILLING_THE_GRID = 6;

export const bento = ({ card, duo, got, collectibles }: BentoInputs): Tile[] => {
  const { mrs, reviews, contrib, days, projects, people, contributorLevel } = card.stats;
  const max = Math.max(mrs, reviews, contrib / 4, days, people * 3, duo, 1);
  const tiles: Weighed[] = [
    { key: 'mrs', label: 'changes merged', value: mrs, weight: mrs },
    { key: 'reviews', label: 'reviews given', value: reviews, weight: reviews },
    { key: 'contrib', label: 'contributions', value: contrib, weight: contrib / 4 },
    { key: 'days', label: 'days live', value: days, weight: days },
    { key: 'projects', label: 'projects', value: projects, weight: people * 3 },
    { key: 'people', label: 'people you built with', value: people, weight: people * 3 },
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
  const ranked = tiles.slice().sort((a, b) => b.weight - a.weight);
  const [large, medium] = ranked;
  if (large) large.size = 'l';
  if (medium) medium.size = 'm';
  const peak = peakOf(card.monthly);
  const months: Tile = {
    label: peak ? `peak month · ${MONTHS[peak.month]}` : 'merges by month',
    months: {
      heights: card.monthly.map((value) => Math.max(6, Math.round((value / Math.max(1, peak?.merged ?? 0)) * 100))),
      peak: peak ? peak.month : -1,
    },
    ratio: 0.5,
    heat: gateHeat(0.5),
  };
  const weighed = ({ weight, ...tile }: Weighed): Tile => {
    const ratio = clamp(weight / max);
    return { ...tile, ratio, heat: gateHeat(0.25 + ratio * 0.75) };
  };
  const rest = tiles.filter((tile) => tile !== large && tile !== medium).map(weighed);
  const last = rest.at(-1);
  if (last && rest.length < SMALL_TILES_FILLING_THE_GRID) last.size = 'fill';
  if (last && rest.length > SMALL_TILES_FILLING_THE_GRID) last.size = 'full';
  return [...[large, medium].flatMap((tile) => (tile ? [weighed(tile)] : [])), months, ...rest];
};
