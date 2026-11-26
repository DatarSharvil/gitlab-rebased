import { describe, expect, it } from 'vitest';
import {
  COLLABORATION_GUESSES_OFF,
  type CollaborationPopulation,
  collaborationReaders,
  GUESSES_OFF,
  type Population,
  readers,
  TYPICAL_COLLABORATION_TEAM,
  TYPICAL_TEAM,
} from '../testing/readerPopulation';
import { ARCHETYPE_HOW, ARCHETYPE_KEYS, type ArchetypeFigures, archetype, signalsOf } from './archetype';
import type { PlayedRoute } from './runPlan';

const typical = (overrides: Partial<ArchetypeFigures> = {}): ArchetypeFigures => ({
  totalAuthoredMRs: 100,
  totalReviewedMRs: 110,
  totalMergedMRs: 88,
  totalLinesAdded: 8250,
  totalLinesDeleted: 3750,
  shrinkingMRs: 27,
  uniqueCollaborators: 63,
  activeDays: 160,
  contributionsBy: {},
  ...overrides,
});

const nothing = (overrides: Partial<ArchetypeFigures> = {}): ArchetypeFigures => ({
  totalAuthoredMRs: 0,
  totalReviewedMRs: 0,
  totalMergedMRs: 0,
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  shrinkingMRs: 0,
  uniqueCollaborators: 0,
  activeDays: 0,
  contributionsBy: {},
  ...overrides,
});

const titleOf = (overrides: Partial<ArchetypeFigures>) => archetype(typical(overrides), 'code').title;

describe('archetype', () => {
  it('reads a reader who reviews far more per change than they write as the Guardian', () => {
    expect(titleOf({ totalReviewedMRs: 400 })).toBe('The Guardian');
  });

  it('reads a reader who merges far more on each day they are active as the Engine', () => {
    expect(
      titleOf({
        totalAuthoredMRs: 330,
        totalReviewedMRs: 363,
        totalMergedMRs: 300,
        totalLinesAdded: 27225,
        totalLinesDeleted: 12375,
        shrinkingMRs: 89,
        uniqueCollaborators: 208,
      }),
    ).toBe('The Engine');
  });

  it('reads no Engine from volume alone: a year half again as big, at the same pace, is not one', () => {
    expect(
      titleOf({
        totalAuthoredMRs: 150,
        totalReviewedMRs: 165,
        totalMergedMRs: 132,
        totalLinesAdded: 12375,
        totalLinesDeleted: 5625,
        shrinkingMRs: 40,
        uniqueCollaborators: 95,
        activeDays: 240,
      }),
    ).not.toBe('The Engine');
  });

  it('reads a reader who works with far more people per change they touch as the Mentor', () => {
    expect(titleOf({ uniqueCollaborators: 160 })).toBe('The Mentor');
  });

  it('reads a reader who adds far more than they remove as the Pioneer', () => {
    expect(titleOf({ totalLinesAdded: 11000, totalLinesDeleted: 1000 })).toBe('The Pioneer');
  });

  it('reads a reader whose changes are far smaller than typical as the Artisan', () => {
    expect(titleOf({ totalLinesAdded: 2400, totalLinesDeleted: 800 })).toBe('The Artisan');
  });

  it('reads a year of one small merge request as the Artisan, since one change shows no lean', () => {
    expect(
      archetype(
        nothing({
          totalAuthoredMRs: 1,
          totalMergedMRs: 1,
          totalLinesAdded: 14,
          totalLinesDeleted: 3,
          uniqueCollaborators: 1,
          activeDays: 1,
        }),
        'code',
      ).title,
    ).toBe('The Artisan');
  });

  it('reads a year with nothing in it as the Artisan, the balanced reading, not a division by zero', () => {
    expect(archetype(nothing(), 'code').title).toBe('The Artisan');
  });

  it('reads one who only reviewed as the Guardian from a handful of reviews', () => {
    expect(archetype(nothing({ totalReviewedMRs: 12, uniqueCollaborators: 4, activeDays: 10 }), 'code').title).toBe(
      'The Guardian',
    );
  });

  it('reads the strongest of the signals that need no lines when the run withheld the line counts', () => {
    expect(
      archetype(
        typical({ totalReviewedMRs: 400, totalLinesAdded: null, totalLinesDeleted: null, shrinkingMRs: null }),
        'code',
      ).title,
    ).toBe('The Guardian');
  });

  it('reads a reader whose merge requests far more often remove than add as the Refactorer', () => {
    expect(titleOf({ shrinkingMRs: 70 })).toBe('The Refactorer');
  });

  it('reads no Refactorer from one huge deletion: a reviewer who once deleted a vendored folder stays the Guardian', () => {
    expect(titleOf({ totalReviewedMRs: 250, totalLinesDeleted: 60000, shrinkingMRs: 28 })).toBe('The Guardian');
  });

  it('reads the strongest lean, not the first one checked: a heavy refactorer who reviews twice as much is the Refactorer', () => {
    expect(titleOf({ totalReviewedMRs: 220, shrinkingMRs: 80 })).toBe('The Refactorer');
  });
});

describe('how each archetype is achieved', () => {
  it.each(['code', 'collaboration'] as const)('names a signal on the %s route for every archetype', (on) => {
    expect(Object.keys(ARCHETYPE_HOW[on])).toEqual([...ARCHETYPE_KEYS]);
    expect(Object.values(ARCHETYPE_HOW[on]).every((how) => how.length > 0)).toBe(true);
  });

  it('gives the reader’s own value on each signal', () => {
    expect(signalsOf(typical(), 'code')).toEqual({
      guardian: 1.1,
      mentor: 0.3,
      engine: 0.55,
      pioneer: 2.2,
      refactorer: 0.27,
      artisan: 120,
    });
  });

  it('gives no value where the signal would divide by zero', () => {
    expect(signalsOf(typical({ totalAuthoredMRs: 0, totalLinesDeleted: 0 }), 'code')).toMatchObject({
      guardian: null,
      pioneer: null,
      artisan: null,
    });
  });

  it('gives no value on a signal that needs the line counts the run withheld', () => {
    expect(signalsOf(typical({ totalLinesAdded: null, totalLinesDeleted: null, shrinkingMRs: null }), 'code')).toEqual({
      guardian: 1.1,
      mentor: 0.3,
      engine: 0.55,
      pioneer: null,
      refactorer: null,
      artisan: null,
    });
  });
});

const reader = (
  authored: number,
  reviewed: number,
  merged: number,
  [added, removed]: [number, number],
  shrinking: number,
  people: number,
  activeDays: number,
): ArchetypeFigures => ({
  totalAuthoredMRs: authored,
  totalReviewedMRs: reviewed,
  totalMergedMRs: merged,
  totalLinesAdded: added,
  totalLinesDeleted: removed,
  shrinkingMRs: shrinking,
  uniqueCollaborators: people,
  activeDays,
  contributionsBy: {},
});

describe('the archetype of people one might meet', () => {
  it.each([
    ['a maintainer who reviews four for each merge request they open', reader(40, 160, 36, [3000, 1400], 11, 60, 120)],
    ['a staff engineer who mostly reviews, and writes a few large ones', reader(25, 140, 22, [5200, 2300], 6, 50, 150)],
    ['a reviewer on the roulette with a light load of their own', reader(60, 200, 54, [5000, 2200], 16, 78, 160)],
    ['a security reviewer with few merge requests of their own', reader(8, 90, 7, [420, 180], 2, 30, 100)],
  ])('reads %s as the Guardian', (_, figures) => {
    expect(archetype(figures, 'code').title).toBe('The Guardian');
  });

  it.each([
    ['an onboarding buddy who works with many different people', reader(80, 90, 70, [6600, 3000], 22, 130, 170)],
    ['a frontend engineer who works across teams', reader(120, 110, 105, [9900, 4500], 32, 160, 190)],
    ['a coordinator who reviews first contributions', reader(30, 60, 27, [2475, 1125], 8, 80, 120)],
    ['a technical writer who helps many teams', reader(70, 40, 63, [4200, 1800], 19, 90, 150)],
  ])('reads %s as the Mentor', (_, figures) => {
    expect(archetype(figures, 'code').title).toBe('The Mentor');
  });

  it.each([
    ['a backend engineer who merges something nearly every day', reader(300, 280, 270, [24750, 11250], 81, 174, 200)],
    ['a release manager merging backports and fixes daily', reader(400, 150, 380, [33000, 15000], 108, 165, 230)],
    ['the fast-moving sole maintainer of a small project', reader(250, 20, 240, [20625, 9375], 68, 40, 180)],
    ['an engineer with a short, intense year', reader(120, 110, 110, [9900, 4500], 32, 69, 60)],
  ])('reads %s as the Engine', (_, figures) => {
    expect(archetype(figures, 'code').title).toBe('The Engine');
  });

  it.each([
    ['the builder of a brand-new service', reader(90, 80, 80, [32000, 2500], 6, 51, 160)],
    ['a prototyper in a new codebase', reader(50, 30, 44, [15000, 1500], 3, 24, 110)],
    ['an engineer adding test coverage everywhere', reader(110, 100, 100, [20000, 2000], 10, 63, 180)],
    ['a technical writer writing new pages', reader(60, 30, 55, [9000, 900], 4, 27, 130)],
  ])('reads %s as the Pioneer', (_, figures) => {
    expect(archetype(figures, 'code').title).toBe('The Pioneer');
  });

  it.each([
    ['an engineer removing feature flags all year', reader(100, 100, 90, [4000, 6500], 60, 60, 170)],
    ['the owner of a deprecation, deleting old code paths', reader(60, 50, 55, [2000, 9000], 40, 33, 140)],
    ['a performance engineer simplifying hot paths', reader(80, 90, 72, [6000, 5500], 45, 51, 160)],
    ['a cleaner of many small things who also shipped one big feature', reader(70, 60, 63, [12000, 4000], 40, 39, 150)],
  ])('reads %s as the Refactorer', (_, figures) => {
    expect(archetype(figures, 'code').title).toBe('The Refactorer');
  });

  it.each([
    ['an engineer of small, careful merge requests', reader(120, 120, 108, [3300, 1500], 32, 72, 200)],
    ['a polisher of tiny interface fixes', reader(150, 120, 135, [2000, 1000], 45, 81, 210)],
    ['a newcomer with one small merge request', reader(1, 0, 1, [14, 3], 0, 1, 1)],
    ['a fixer of typos across the handbook', reader(200, 50, 190, [1250, 1150], 70, 75, 180)],
  ])('reads %s as the Artisan', (_, figures) => {
    expect(archetype(figures, 'code').title).toBe('The Artisan');
  });
});

const sharesAmong = (people: readonly ArchetypeFigures[], on: PlayedRoute = 'code') => {
  const counts = new Map(ARCHETYPE_KEYS.map((key) => [key, 0]));
  for (const figures of people) {
    const key = archetype(figures, on).key;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return ARCHETYPE_KEYS.map((key) => [key, (counts.get(key) ?? 0) / people.length] as const);
};

describe('the share of readers each archetype takes', () => {
  const shares = (population: Population, seed: number) => sharesAmong(readers(population, 2000, seed));

  it('gives every archetype between 8% and 30% of the typical team the constants assume', () => {
    for (const [key, share] of shares(TYPICAL_TEAM, 575)) {
      expect(share, key).toBeGreaterThanOrEqual(0.08);
      expect(share, key).toBeLessThanOrEqual(0.3);
    }
  });

  it.each(GUESSES_OFF.map(({ name, population }, at) => [name, population, at] as const))(
    'lets no archetype vanish under 2% or take over 35% when the guess of %s is off',
    (_, population, at) => {
      for (const [key, share] of shares(population, 576 + at)) {
        expect(share, key).toBeGreaterThanOrEqual(0.02);
        expect(share, key).toBeLessThanOrEqual(0.35);
      }
    },
  );
});

describe('the share of collaboration readers each archetype takes', () => {
  const shares = (population: CollaborationPopulation, seed: number) =>
    sharesAmong(
      collaborationReaders(population, 2000, seed).map(({ figures }) => figures),
      'collaboration',
    );

  it('gives every archetype between 8% and 30% of the typical collaboration team the constants assume', () => {
    for (const [key, share] of shares(TYPICAL_COLLABORATION_TEAM, 1051)) {
      expect(share, key).toBeGreaterThanOrEqual(0.08);
      expect(share, key).toBeLessThanOrEqual(0.3);
    }
  });

  it.each(COLLABORATION_GUESSES_OFF.map(({ name, population }, at) => [name, population, at] as const))(
    'lets no archetype vanish under 2% or take over 35% when the guess of %s is off',
    (_, population, at) => {
      for (const [key, share] of shares(population, 1052 + at)) {
        expect(share, key).toBeGreaterThanOrEqual(0.02);
        expect(share, key).toBeLessThanOrEqual(0.35);
      }
    },
  );

  it.each([0.06, 0.12, 0.2])(
    'gives the Artisan the designers, so its share is theirs, within 3 points, where %s of the team design',
    (designers) => {
      const team = collaborationReaders({ ...TYPICAL_COLLABORATION_TEAM, designers }, 2000, 1051);
      const artisanShare = (people: readonly ArchetypeFigures[]) =>
        Object.fromEntries(sharesAmong(people, 'collaboration')).artisan ?? 0;
      const designing = team.filter(({ designer }) => designer).map(({ figures }) => figures);
      expect(artisanShare(designing)).toBeGreaterThanOrEqual(0.97);
      expect(Math.abs(artisanShare(team.map(({ figures }) => figures)) - designing.length / team.length)).toBeLessThan(
        0.03,
      );
    },
  );
});
