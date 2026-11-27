// Ported from kit 2026-11-08.
export const CEILINGS = {
  plank: 60,
  light: 60,
  letter: 60,
  block: 48,
  pillar: 14,
  house: 24,
  window: 16,
  frame: 20,
} as const;

export type ObjectKind = keyof typeof CEILINGS;

export interface Bundle {
  per: number;
  count: number;
}

const BUNDLES = [2, 5, 10, 25, 50] as const;

const LARGEST = BUNDLES[BUNDLES.length - 1] as number;

export const bundleOf = (units: number, ceiling: number): Bundle => {
  const per = units <= ceiling ? 1 : (BUNDLES.find((k) => Math.ceil(units / k) <= ceiling) ?? LARGEST);
  return { per, count: Math.ceil(units / per) };
};

export interface Beacon {
  name: string | null;
  merged: number;
  projects: number;
  href?: string;
}

export interface Teammate {
  username: string;
  exchanges: number;
  others: number;
  href?: string;
}

export interface AwardFrame {
  name: string;
  awards: number;
  rarity: number | null;
}

export interface LevelObjects {
  planks?: Bundle & { monthLines: number[]; monthLabels?: string[]; monthHrefs?: (string | null)[] };
  lights?: Bundle;
  letters?: Bundle;
  blocks?: Bundle & { lit: number };
  pillars?: Bundle;
  beacons?: Beacon[];
  houses?: Bundle;
  teammates?: Teammate[];
  windows?: { per: number; counts: number[] };
  frames?: AwardFrame[];
}

export const objectsOf = (kind: ObjectKind, units: number): Bundle => bundleOf(units, CEILINGS[kind]);

export const objectsWithin = (kind: ObjectKind, units: number): Bundle => {
  const ceiling = CEILINGS[kind];
  const bundle = bundleOf(units, ceiling);
  if (bundle.count <= ceiling) return bundle;
  const per = LARGEST * Math.ceil(units / (LARGEST * ceiling));
  return { per, count: Math.ceil(units / per) };
};

export const beaconsOf = (
  others: readonly { name: string | null; merged: number; href?: string }[],
  per: number,
): Beacon[] =>
  Array.from({ length: Math.ceil(others.length / per) }, (_, i) => {
    const bundle = others.slice(i * per, i * per + per);
    const href = per === 1 ? bundle[0]?.href : undefined;
    return {
      name: bundle[0]?.name ?? null,
      merged: bundle.reduce((sum, { merged }) => sum + merged, 0),
      projects: bundle.length,
      ...(href && { href }),
    };
  });

export const distinctlyNamed = <Row extends { name: string | null; path: string | null }>(
  rows: readonly Row[],
): Row[] => {
  const names = rows.map(({ name }) => name);
  return rows.map((row) =>
    row.name !== null && names.indexOf(row.name) !== names.lastIndexOf(row.name)
      ? { ...row, name: row.path ?? row.name }
      : row,
  );
};

export const teammatesOf = (
  people: readonly { username: string; exchanges: number; href?: string }[],
  per: number,
): Teammate[] =>
  Array.from({ length: Math.ceil(people.length / per) }, (_, i) => {
    const bundle = people.slice(i * per, i * per + per);
    const href = per === 1 ? bundle[0]?.href : undefined;
    return {
      username: bundle[0]?.username ?? '',
      exchanges: bundle.reduce((sum, { exchanges }) => sum + exchanges, 0),
      others: bundle.length - 1,
      ...(href && { href }),
    };
  });

interface Awarded {
  name: string;
  count: number;
  rarity: number | null;
  contributorLevel: boolean;
}

const UNRANKED = -1;

const rank = ({ rarity }: { rarity: number | null }) => rarity ?? UNRANKED;

export const inTheRow = <Achievement extends Awarded>(achievements: readonly Achievement[]): Achievement[] =>
  achievements.filter(({ contributorLevel }) => !contributorLevel);

export const framesOf = (achievements: readonly Awarded[], most: number = CEILINGS.frame): AwardFrame[] =>
  inTheRow(achievements)
    .sort((a, b) => rank(b) - rank(a) || b.count - a.count)
    .slice(0, most)
    .sort((a, b) => rank(a) - rank(b) || b.count - a.count)
    .map(({ name, count, rarity }) => ({ name, awards: count, rarity }));
