import type { ArchetypeFigures } from '../index/archetype';

export interface Population {
  authored: number;
  reviewsPerMR: number;
  activeDays: number;
  peoplePerMR: number;
  linesPerMR: number;
  addedPerRemoved: number;
}

export const TYPICAL_TEAM: Population = {
  authored: 90,
  reviewsPerMR: 1,
  activeDays: 170,
  peoplePerMR: 0.3,
  linesPerMR: 50,
  addedPerRemoved: 2.5,
};

const OFF_BY: Record<keyof Population, readonly [number, number]> = {
  authored: [50, 160],
  reviewsPerMR: [0.7, 1.4],
  activeDays: [140, 200],
  peoplePerMR: [0.22, 0.4],
  linesPerMR: [35, 70],
  addedPerRemoved: [2, 3],
};

export const GUESSES_OFF = (Object.keys(OFF_BY) as (keyof Population)[]).flatMap((guess) =>
  OFF_BY[guess].map((value) => ({ name: `${guess} ${value}`, population: { ...TYPICAL_TEAM, [guess]: value } })),
);

const seeded = (seed: number) => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};

export const readers = (population: Population, size: number, seed: number): ArchetypeFigures[] => {
  const random = seeded(seed);
  const normal = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  const around = (median: number, spread: number) => median * Math.exp(spread * normal());

  return Array.from({ length: size }, () => {
    const authored = Math.max(1, Math.round(around(population.authored, 0.8)));
    const reviewed = Math.round(authored * around(population.reviewsPerMR, 0.8));
    const busier = (authored / population.authored) ** 0.3;
    const activeDays = Math.min(365, Math.max(1, Math.round(around(population.activeDays * busier, 0.35))));
    const leaning = around(population.addedPerRemoved, 0.5);
    const sized = around(population.linesPerMR, 0.5);
    let added = 0;
    let deleted = 0;
    let shrinking = 0;
    for (let mr = 0; mr < authored; mr += 1) {
      const lines = sized * Math.exp(1.4 * normal());
      const addedPerRemoved = leaning * Math.exp(1.3 * normal());
      added += (lines * addedPerRemoved) / (1 + addedPerRemoved);
      deleted += lines / (1 + addedPerRemoved);
      if (addedPerRemoved < 1) shrinking += 1;
    }
    return {
      totalAuthoredMRs: authored,
      totalReviewedMRs: reviewed,
      totalMergedMRs: Math.round(authored * 0.85),
      totalLinesAdded: Math.round(added),
      totalLinesDeleted: Math.round(deleted),
      shrinkingMRs: shrinking,
      uniqueCollaborators: Math.round((authored + reviewed) * around(population.peoplePerMR, 0.5)),
      activeDays,
    };
  });
};
