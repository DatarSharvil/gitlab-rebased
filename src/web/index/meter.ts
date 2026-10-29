import { COOL, mix, ORANGE, PEACH, PINK, PURPLE, type Rgb } from './palette';
import { GUTTER, lerp, type StageGeometry } from './stage';

export type Gathering =
  | { readonly kind: 'rest' }
  | { readonly kind: 'queued'; readonly position: number; readonly of: number }
  | { readonly kind: 'sets'; readonly done: number; readonly of: number; readonly held: boolean }
  | { readonly kind: 'whole'; readonly of: number }
  | { readonly kind: 'stopped' };

export const REST: Gathering = { kind: 'rest' };

export const showsARun = (gathering: Gathering): gathering is Extract<Gathering, { of: number }> =>
  gathering.kind !== 'rest' && gathering.kind !== 'stopped';

const SET_INKS: readonly Rgb[] = [PEACH, ORANGE, PINK, PURPLE, COOL];

export const inkOf = (set: number, of: number): Rgb => {
  const along = (of > 1 ? set / (of - 1) : 0) * (SET_INKS.length - 1);
  const from = Math.min(SET_INKS.length - 2, Math.floor(along));
  return mix(SET_INKS[from] ?? PEACH, SET_INKS[from + 1] ?? COOL, along - from);
};

export const doneOf = (gathering: Gathering): number => {
  if (gathering.kind === 'sets') return Math.min(gathering.done, gathering.of);
  return gathering.kind === 'whole' ? gathering.of : 0;
};

const shareOf = (gathering: Gathering): number | undefined => {
  if (!showsARun(gathering)) return undefined;
  return gathering.of > 0 ? doneOf(gathering) / gathering.of : 1;
};

const along = (geometry: StageGeometry, share: number): number => lerp(GUTTER, geometry.right, share);

export const meterHead = (geometry: StageGeometry, gathering: Gathering): number | undefined => {
  const share = shareOf(gathering);
  return share === undefined ? undefined : along(geometry, share);
};

interface InkStop {
  x: number;
  ink: Rgb;
  lit: boolean;
}

export const inkStops = (geometry: StageGeometry, gathering: Gathering): InkStop[] => {
  if (!showsARun(gathering)) return [];
  const { of } = gathering;
  const done = doneOf(gathering);
  return Array.from({ length: of - done }, (_, ahead) => ({
    x: along(geometry, (done + ahead + 1) / of),
    ink: inkOf(done + ahead, of),
    lit: ahead === 0 && gathering.kind === 'sets',
  }));
};

export const LONGEST_STEP = 0.1;

const held = (gathering: Gathering): boolean => gathering.kind === 'sets' && gathering.held;

export const meterClock = () => {
  let drift = 0;
  let last: number | undefined;
  return (time: number, gathering: Gathering): number => {
    const step = last === undefined ? 0 : Math.min(Math.max(time - last, 0), LONGEST_STEP);
    last = time;
    if (!held(gathering)) drift += step;
    return drift;
  };
};
