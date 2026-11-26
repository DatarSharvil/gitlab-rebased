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

const drawer = (seed: number) => {
  const random = seeded(seed);
  const normal = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  const around = (median: number, spread: number) => median * Math.exp(spread * normal());
  return { random, normal, around };
};

export const readers = (population: Population, size: number, seed: number): ArchetypeFigures[] => {
  const { normal, around } = drawer(seed);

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
      contributionsBy: {},
    };
  });
};

export interface CollaborationPopulation {
  contributions: number;
  perActiveDay: number;
  openShare: number;
  closeShare: number;
  approvalsPerOpened: number;
  designers: number;
  peoplePerAction: number;
}

export const TYPICAL_COLLABORATION_TEAM: CollaborationPopulation = {
  contributions: 80,
  perActiveDay: 1.8,
  openShare: 0.15,
  closeShare: 0.06,
  approvalsPerOpened: 0.4,
  designers: 0.12,
  peoplePerAction: 0.1,
};

const COLLABORATION_OFF_BY: Record<keyof CollaborationPopulation, readonly [number, number]> = {
  contributions: [40, 160],
  perActiveDay: [1.5, 2.2],
  openShare: [0.11, 0.2],
  closeShare: [0.045, 0.085],
  approvalsPerOpened: [0.28, 0.56],
  designers: [0.06, 0.2],
  peoplePerAction: [0.07, 0.14],
};

export const COLLABORATION_GUESSES_OFF = (
  Object.keys(COLLABORATION_OFF_BY) as (keyof CollaborationPopulation)[]
).flatMap((guess) =>
  COLLABORATION_OFF_BY[guess].map((value) => ({
    name: `${guess} ${value}`,
    population: { ...TYPICAL_COLLABORATION_TEAM, [guess]: value },
  })),
);

interface CollaborationReader {
  designer: boolean;
  figures: ArchetypeFigures;
}

export const collaborationReaders = (
  population: CollaborationPopulation,
  size: number,
  seed: number,
): CollaborationReader[] => {
  const { random, around } = drawer(seed);
  const split = (total: number, weights: readonly number[]): number[] => {
    const sum = weights.reduce((a, b) => a + b, 0);
    const counts = weights.map(() => 0);
    for (let i = 0; i < total; i += 1) {
      let pick = random() * sum;
      let index = 0;
      while (pick > (weights[index] ?? 0) && index < weights.length - 1) {
        pick -= weights[index] ?? 0;
        index += 1;
      }
      counts[index] = (counts[index] ?? 0) + 1;
    }
    return counts;
  };

  return Array.from({ length: size }, () => {
    const total = Math.max(1, Math.round(around(population.contributions, 0.9)));
    const designer = random() < population.designers;
    const opening = around(population.openShare, 0.5);
    const closing = around(population.closeShare, 0.6);
    let weights = [
      opening,
      closing,
      opening * around(population.approvalsPerOpened, 0.9),
      around(0.04, 0.8),
      designer ? around(0.3, 0.5) : 0,
    ];
    const rest = weights.reduce((a, b) => a + b, 0);
    if (rest > 0.9) weights = weights.map((weight) => (weight * 0.9) / rest);
    const [opened = 0, closed = 0, approved = 0, pushed = 0, design = 0] = weights;
    const [commented = 0, issueOpened = 0, mergeRequestOpened = 0, issueClosed = 0, merged = 0, shut = 0, ...others] =
      split(total, [
        1 - (opened + closed + approved + pushed + design),
        opened * 0.75,
        opened * 0.25,
        closed * 0.6,
        closed * 0.25,
        closed * 0.15,
        approved,
        pushed,
        design,
      ]);
    const [approvals = 0, pushes = 0, designs = 0] = others;
    const perDay = Math.max(1, around(population.perActiveDay * (total / population.contributions) ** 0.3, 0.3));
    return {
      designer,
      figures: {
        totalAuthoredMRs: mergeRequestOpened,
        totalReviewedMRs: 0,
        totalMergedMRs: 0,
        totalLinesAdded: null,
        totalLinesDeleted: null,
        shrinkingMRs: null,
        uniqueCollaborators: Math.round((commented + approvals) * around(population.peoplePerAction, 0.6)),
        activeDays: Math.min(365, total, Math.max(1, Math.round(total / perDay))),
        contributionsBy: {
          commented,
          issueOpened,
          mergeRequestOpened,
          issueClosed,
          mergeRequestMerged: merged,
          mergeRequestClosed: shut,
          approved: approvals,
          pushed: pushes,
          design: designs,
        },
      },
    };
  });
};
