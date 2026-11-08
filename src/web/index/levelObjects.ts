// Ported from kit 2026-11-08.
export const CEILINGS = { plank: 60, light: 60, letter: 60, block: 48, pillar: 14, house: 24, window: 16 } as const;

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

export interface LevelObjects {
  planks?: Bundle & { monthLines: number[] };
  lights?: Bundle;
  letters?: Bundle;
  blocks?: Bundle & { lit: number };
  pillars?: Bundle;
  houses?: Bundle;
  windows?: { per: number; counts: number[] };
}

export const objectsOf = (kind: ObjectKind, units: number): Bundle => bundleOf(units, CEILINGS[kind]);
