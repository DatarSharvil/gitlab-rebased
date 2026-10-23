import { CARD_STATS, type CardStat, type CardStatId } from './yourCardFrame';

export const pickedOf = (offered: readonly CardStat[], stored: readonly CardStatId[] | null): CardStatId[] =>
  stored ? [...stored] : offered.slice(0, CARD_STATS).map(({ id }) => id);

export const togglePick = (picked: readonly CardStatId[], id: CardStatId): CardStatId[] =>
  picked.includes(id) ? picked.filter((each) => each !== id) : [...picked, id];

export const pickCount = (offered: readonly CardStat[], picked: readonly CardStatId[]): string =>
  `${offered.filter(({ id }) => picked.includes(id)).length} of ${offered.length}`;

export const PICK_KEY = 'rebased:stats';
const STAT_IDS: readonly string[] = ['merged', 'reviews', 'people', 'streak', 'haul', 'fastest'] satisfies CardStatId[];

type PickStorage = Pick<Storage, 'getItem' | 'setItem'>;

const isPick = (value: unknown): value is CardStatId[] =>
  Array.isArray(value) &&
  value.every((id) => typeof id === 'string' && STAT_IDS.includes(id)) &&
  new Set(value).size === value.length;

export const loadPick = (storage: () => PickStorage): CardStatId[] | null => {
  try {
    const stored: unknown = JSON.parse(storage().getItem(PICK_KEY) ?? 'null');
    return isPick(stored) ? stored : null;
  } catch {
    return null;
  }
};

export const savePick = (storage: () => PickStorage, picked: readonly CardStatId[]): void => {
  try {
    storage().setItem(PICK_KEY, JSON.stringify(picked));
  } catch {
    // Safari's private mode and a full quota throw from setItem.
  }
};
