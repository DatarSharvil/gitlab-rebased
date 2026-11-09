import { describe, expect, it } from 'vitest';
import { builderTypeCopy } from '../archetypeCopy';
import { peakOf } from '../peakMonth';
import { type LevelCopyText, shownCopy, spoken } from '../phrases';
import { bridgeCopy } from './bridgeFrame';
import { buildWithGitLabCopy } from './buildWithGitLabFrame';
import { campCopy } from './campFrame';
import { climbCopy } from './climbFrame';
import { crewCopy } from './crewFrame';
import { gardenCopy } from './gardenFrame';
import { heartsCopy } from './heartsFrame';
import { meadowCopy, rhythmOf } from './meadowFrame';
import { mineCopy } from './mineFrame';
import { startCopy } from './startFrame';

const said = (copy: LevelCopyText) => {
  const { headline, body } = shownCopy(copy);
  return [spoken(headline), ...body.map(spoken)];
};

const keyOf = (copy: LevelCopyText) =>
  shownCopy(copy).headline.flatMap((phrase) => (typeof phrase !== 'string' && phrase.key ? [phrase.text] : []));

describe('the start', () => {
  it('dates the first step, the date in orange', () => {
    expect(said(startCopy('2026-01-16'))).toEqual(['Your journey began on January 16, 2026.', 'Your first step.']);
    expect(keyOf(startCopy('2026-01-16'))).toEqual(['January 16, 2026']);
  });

  it('starts the journey here for a year with nothing merged', () => {
    expect(said(startCopy(null))[0]).toBe('Your journey starts here.');
  });
});

describe('the bridge', () => {
  it('counts the changes shipped', () => {
    expect(said(bridgeCopy({ totalMergedMRs: 39 }))).toEqual([
      'This year, you shipped 39 changes.',
      'Each one went through review and landed.',
    ]);
    expect(said(bridgeCopy({ totalMergedMRs: 1 }))[0]).toBe('This year, you shipped 1 change.');
  });

  it('leaves the river uncrossed with nothing shipped', () => {
    expect(said(bridgeCopy({ totalMergedMRs: 0 }))).toEqual([
      'Your road is open.',
      'Your first merged change will lay the first plank.',
    ]);
  });
});

describe('the mine', () => {
  const streak = { days: 17, from: '2026-11-04', to: '2026-11-20' };
  const mine = (contributions: number, more: Partial<Parameters<typeof mineCopy>[0]> = {}) =>
    mineCopy({ contributions, activeDays: 137, longestStreak: null, dailyContributions: [1, 2], ...more });

  it.each([
    [495, 'You forged 495 contributions. That’s quite a haul.'],
    [150, 'You forged 150 contributions this year.'],
    [12, '12 contributions, forged one by one.'],
    [1, '1 contribution, the first one you forged.'],
    [3, '3 contributions forged. Every haul starts somewhere.'],
    [0, 'Your forge is ready to fire up.'],
  ])('%i: %s', (contributions, headline) => {
    expect(said(mine(contributions))[0]).toBe(headline);
  });

  it('keys the contributions, or the forge waiting to fire up', () => {
    expect(keyOf(mine(495))).toEqual(['495']);
    expect(keyOf(mine(0))).toEqual(['fire up']);
    expect(said(mine(0))[1]).toBe('Your first contribution starts the haul.');
  });

  it('tells the active days with the longest streak of five days or more', () => {
    expect(said(mine(495, { longestStreak: streak }))).toEqual([
      'You forged 495 contributions. That’s quite a haul.',
      'Across 137 days, including a 17-day streak (Nov 4 to Nov 20).',
    ]);
  });

  it('tells the active days with the biggest day when the streak is short or withheld', () => {
    expect(said(mine(495, { longestStreak: { ...streak, days: 3 }, dailyContributions: [22] }))[1]).toBe(
      'Across 137 days, with 22 on your biggest day.',
    );
    expect(said(mine(495, { dailyContributions: [2] }))[1]).toBe('Across 137 days.');
    expect(said(mine(3, { activeDays: 1 })).slice(1)).toEqual(['On 1 day.', 'There’s plenty more to forge.']);
  });

  it('tells the streak alone when the active days are missing', () => {
    expect(said(mine(495, { activeDays: 0, longestStreak: streak }))).toEqual([
      'You forged 495 contributions. That’s quite a haul.',
      'Your longest streak ran 17 days (Nov 4 to Nov 20).',
    ]);
  });

  it('drops the clause about the days altogether with neither active days nor a streak', () => {
    expect(said(mine(495, { activeDays: 0, dailyContributions: [22] }))).toEqual([
      'You forged 495 contributions. That’s quite a haul.',
    ]);
    expect(said(mine(3, { activeDays: 0 }))).toEqual([
      '3 contributions forged. Every haul starts somewhere.',
      'There’s plenty more to forge.',
    ]);
  });
});

describe('the meadow', () => {
  const parts = (morning: number, afternoon: number, evening: number, night = 0) => [
    { part: 'night' as const, contributions: night },
    { part: 'morning' as const, contributions: morning },
    { part: 'afternoon' as const, contributions: afternoon },
    { part: 'evening' as const, contributions: evening },
  ];

  it('reads the busiest part of the day once the year has ten contributions', () => {
    expect(rhythmOf({ contributions: 40, dayParts: parts(30, 5, 5) })).toBe('morning');
    expect(rhythmOf({ contributions: 40, dayParts: parts(5, 30, 5) })).toBe('afternoon');
    expect(rhythmOf({ contributions: 40, dayParts: parts(5, 5, 30) })).toBe('evening');
    expect(rhythmOf({ contributions: 9, dayParts: parts(30, 5, 5) })).toBe('new');
  });

  it('counts a night owl as an evening one, the meadow having three parts', () => {
    expect(rhythmOf({ contributions: 40, dayParts: parts(2, 2, 2, 30) })).toBe('evening');
  });

  it('calls a day with no part holding two fifths of it steady', () => {
    expect(rhythmOf({ contributions: 40, dayParts: parts(10, 11, 10, 9) })).toBe('steady');
  });

  it('says the source’s line for each rhythm', () => {
    expect(said(meadowCopy('morning'))).toEqual([
      'Your energy peaks in the morning.',
      'A fresh start is when you make the most progress.',
    ]);
    expect(said(meadowCopy('steady'))[0]).toBe('You’re a steady contributor.');
    expect(said(meadowCopy('new'))[0]).toBe('Your rhythm is just taking shape.');
  });
});

describe('the camp', () => {
  const camp = (here: number, all: number, name: string | null = 'contributors-gitlab-com') =>
    said(campCopy({ projectMerges: [{ name, merged: here }], totalMergedMRs: all }));

  it.each([
    [23, 39, ['You made camp in contributors-gitlab-com.', '23 of your 39 changes happened here.']],
    [39, 39, ['You made camp in contributors-gitlab-com.', 'All 39 of your changes happened here.']],
    [5, 40, ['Your busiest camp was contributors-gitlab-com.', '5 changes happened here.']],
    [12, 39, ['You made camp in contributors-gitlab-com.', 'Your busiest spot: 12 changes happened here.']],
    [
      3,
      4,
      ['You pitched your first camp in contributors-gitlab-com.', '4 changes so far, and the road is just starting.'],
    ],
  ])('%i of %i', (here, all, copy) => {
    expect(camp(here, all)).toEqual(copy);
  });

  it('never names a private project', () => {
    expect(camp(23, 39, null)[0]).toBe('You made camp in a private project.');
  });

  it('has no camp yet with nothing merged', () => {
    expect(said(campCopy({ projectMerges: [], totalMergedMRs: 0 }))[0]).toBe('Your first camp is ahead.');
  });
});

describe('the garden', () => {
  const projects = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      name: ['contributors-gitlab-com', 'handbook', 'www-gitlab-com', 'gitlab-ui'][index] ?? `p${index}`,
      merged: count - index,
    }));

  it.each([
    [
      12,
      'Beyond camp, your work took root in 11 more projects.',
      'The tallest was handbook, with www-gitlab-com, gitlab-ui and 8 more spreading nearby.',
    ],
    [
      4,
      'Beyond camp, your work took root in 3 more projects.',
      'The tallest was handbook, with www-gitlab-com and gitlab-ui spreading nearby.',
    ],
    [2, 'Beyond camp, your work took root in one more project.', 'Alongside your camp grew handbook.'],
  ])('%i projects, the camp’s among them', (count, headline, body) => {
    expect(said(gardenCopy({ projectMerges: projects(count) }))).toEqual([headline, body]);
  });

  it('drops the other projects’ clause when the camp was the only one', () => {
    expect(said(gardenCopy({ projectMerges: projects(1) }))).toEqual([
      'Your work grew in one place.',
      'Every change bloomed at camp.',
    ]);
  });

  it('waits for a first project when nothing was merged', () => {
    expect(said(gardenCopy({ projectMerges: [] }))).toEqual([
      'Your garden is still to grow.',
      'Each project beyond your camp will be a flower.',
    ]);
  });

  it('leaves private projects out of the names, counting them still', () => {
    const merges = [
      { name: 'camp', merged: 20 },
      { name: null, merged: 9 },
      { name: 'handbook', merged: 4 },
      { name: null, merged: 2 },
      { name: null, merged: 1 },
    ];
    expect(said(gardenCopy({ projectMerges: merges }))[1]).toBe(
      'The tallest was a private project, with handbook and 2 more spreading nearby.',
    );
    expect(said(gardenCopy({ projectMerges: merges.slice(0, 2) }))[1]).toBe(
      'Alongside your camp grew a private project.',
    );
  });
});

describe('the climb', () => {
  const monthly = [2, 1, 3, 2, 1, 2, 3, 16, 2, 3, 2, 2];

  it('names the peak month and its pace against the rest of the year', () => {
    expect(peakOf(monthly)).toEqual({ month: 7, merged: 16, pace: 7.7 });
    expect(said(climbCopy({ monthlyMerges: monthly }))).toEqual([
      'Then came August, your big climb.',
      '16 changes, 7.7× your usual pace.',
    ]);
  });

  it('calls a peak with nothing else that year the busiest month, without a pace', () => {
    const lone = [0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(said(climbCopy({ monthlyMerges: lone }))[1]).toBe('4 changes, your busiest month.');
  });

  it('leaves the climb ahead with nothing merged', () => {
    expect(peakOf(Array(12).fill(0))).toBeNull();
    expect(said(climbCopy({ monthlyMerges: Array(12).fill(0) }))[0]).toBe('Your climb is still ahead.');
  });
});

describe('the crew', () => {
  it('says Duo came along, and counts the merge requests it reviewed', () => {
    expect(said(crewCopy({ duoReviewedMRs: 42 }))).toEqual([
      'You didn’t climb alone.',
      'Duo reviewed 42 of your merge requests.',
    ]);
    expect(keyOf(crewCopy({ duoReviewedMRs: 42 }))).toEqual(['alone']);
    expect(said(crewCopy({ duoReviewedMRs: 1 }))[1]).toBe('Duo reviewed 1 of your merge requests.');
  });
});

describe('the hearts', () => {
  it.each([
    [22, 103, ['You helped 22 teammates keep going.', '103 reviews, each one a heart.']],
    [1, 1, ['You helped a teammate keep going.', '1 review, each one a heart.']],
    [0, 5, ['Your reviews kept work moving.', '5 reviews, each one a heart.']],
    [3, 0, ['You helped 3 teammates keep going.', 'Every comment you leave is a heart.']],
    [0, 0, ['Your road is open for company.', 'The first review you give lights up a heart.']],
  ])('%i teammates, %i reviews', (people, reviews, copy) => {
    expect(said(heartsCopy({ uniqueCollaborators: people, totalReviewedMRs: reviews }))).toEqual(copy);
  });
});

describe('build with GitLab', () => {
  it('dims how GitLab began, and says the rest the same for everyone', () => {
    const { headline } = shownCopy(buildWithGitLabCopy());
    expect(headline[0]).toEqual({ text: 'GitLab began with a commit.', key: false, dim: true });
    expect(said(buildWithGitLabCopy())).toEqual([
      'GitLab began with a commit. Now millions of people build together.',
      'You’re part of how it keeps growing.',
    ]);
  });
});

describe('your builder type', () => {
  const figures = { totalAuthoredMRs: 39, totalReviewedMRs: 103, totalLinesAdded: 2289, totalLinesDeleted: 1418 };

  it('names the archetype and says its line, computed as the source does', () => {
    expect(said(builderTypeCopy(figures))).toEqual([
      'You’re The Guardian.',
      'Nearly 3 in 4 of the changes you touched were someone else’s, and you looked after them.',
      'A Guardian keeps the trunk strong so everyone else can keep growing.',
    ]);
    expect(said(builderTypeCopy({ ...figures, totalReviewedMRs: 60 }))[1]).toBe(
      'For every change you shipped, you reviewed 1.5.',
    );
    expect(said(builderTypeCopy({ ...figures, totalAuthoredMRs: 240, totalReviewedMRs: 10 }))[1]).toBe(
      'You shipped 240 changes, about 20 a month.',
    );
    expect(
      said(builderTypeCopy({ ...figures, totalReviewedMRs: 0, totalLinesAdded: 5000, totalLinesDeleted: 1000 }))[1],
    ).toBe('You added 5.0× more than you removed.');
    expect(
      said(builderTypeCopy({ ...figures, totalReviewedMRs: 0, totalLinesAdded: 1000, totalLinesDeleted: 2500 }))[1],
    ).toBe('You removed 2.5× more than you added.');
    expect(said(builderTypeCopy({ ...figures, totalReviewedMRs: 0 }))[1]).toBe(
      'You cleared 38% of the code you touched.',
    );
  });

  it('uses this app’s names for the archetypes the source called Machine and Builder', () => {
    expect(said(builderTypeCopy({ ...figures, totalAuthoredMRs: 240, totalReviewedMRs: 10 }))[0]).toBe(
      'You’re The Engine.',
    );
    expect(
      said(builderTypeCopy({ ...figures, totalReviewedMRs: 0, totalLinesAdded: 5000, totalLinesDeleted: 1000 }))[0],
    ).toBe('You’re The Pioneer.');
  });

  it('calls the reader a builder when the run withheld the lines the archetype needs', () => {
    expect(said(builderTypeCopy({ ...figures, totalLinesAdded: null, totalLinesDeleted: null }))[0]).toBe(
      'You’re a builder.',
    );
  });
});
