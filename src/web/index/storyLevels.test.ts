import { describe, expect, it } from 'vitest';
import { type ArchetypeKey, archetype } from './archetype';
import {
  ACHIEVEMENT_CASES,
  COLLABORATION_CASES,
  COMPLEX_CASES,
  DUO_CASES,
  EDGE_CASES,
  FIXTURE_INSTANCE,
  FIXTURE_YEAR,
  FIXTURES,
  linesWithheld,
  MOMENT_CASES,
  READ_ON,
  ROUTE_CASES,
  type StoryFixture,
} from './figureFixtures';
import { LEVEL_PLANS, runKitsOf } from './game/levelPlans';
import { playLevel } from './game/playLevel';
import { counterLine } from './levelCopy';
import { type LevelCopyText, linkRuns, type Phrase, shownCopy, spoken } from './phrases';
import { runPlan } from './runPlan';
import { inTheSampleVoice } from './sampleVoice';
import { type StoryFigures, type StorySources, storyFigures } from './storyFigures';
import { type LevelId, type StoryLevel, seenBy, storyLevels } from './storyLevels';
import { storyYear } from './storyYear';

const context = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const guardian = FIXTURES.guardian.figures;

const duoReviewed = { ...guardian, duoReviewedMRs: 42 };

const levelsOf = (figures: StoryFigures) => runPlan(figures, context).levels;

const levelOf = (figures: StoryFigures, id: LevelId): StoryLevel => {
  const found = levelsOf(figures).find((level) => level.id === id);
  if (!found) throw new Error(`${id} is not in the run`);
  return found;
};

const read = (copy: LevelCopyText | undefined): string[] => {
  if (!copy) return [];
  const { headline, body, moment } = shownCopy(copy);
  return [spoken(headline), ...body.map(spoken), ...(moment ? [spoken(moment)] : [])];
};

const tally = (level: StoryLevel): string =>
  (level.copy.tally ?? []).map((clause) => spoken(shownCopy({ headline: clause, body: [] }).headline)).join(' · ');

const keyed = (phrases: readonly Phrase[]) =>
  phrases.flatMap((phrase) => (typeof phrase !== 'string' && phrase.key ? [phrase.figure] : []));

describe('the levels of a run', () => {
  it('runs fourteen levels as two nights that each end in a dawn, then indoors', () => {
    expect(levelsOf(duoReviewed).map(({ name }) => name)).toEqual([
      'Boot',
      'First commit',
      'Boardwalk',
      'Glow water',
      'First light',
      'Duo bay',
      'Stilt village',
      'Camp',
      'Beacons',
      'The big climb',
      'The complex',
      'The canal',
      'The workshop',
      'Your class',
    ]);
  });

  it('numbers the HUD across every level', () => {
    expect(levelsOf(duoReviewed).map(({ hud }) => `${hud.number} / ${hud.total}`)).toEqual(
      Array.from({ length: 14 }, (_, index) => `${index + 1} / 14`),
    );
  });

  it('gives each level the kit’s objective and HUD code', () => {
    expect(levelsOf(duoReviewed).map(({ objective, code }) => [objective, code])).toEqual([
      ['Boot the runner', 'SYS/BOOT'],
      ['Trace the first signal', 'EVT/DAY-008'],
      ['Lay the boardwalk', 'MR/034'],
      ['Light the glow water', 'CTB/110'],
      ['Read the clock', 'CLK/AM'],
      ['Watch Duo work', 'DUO/042'],
      ['Light the village', 'RV/244'],
      ['Make camp', 'BASE/018'],
      ['Light the beacons', 'PRJ/008'],
      ['Find the peak month', 'PK/03'],
      ['Light the network', 'NET/031'],
      ['Open the pipes', 'MAIN/HEAD'],
      ['Light the reactors', undefined],
      ['Receive your reading', 'CLS/GRD'],
    ]);
  });
});

describe('Boot', () => {
  it('greets the reader by name with their year and its levels, and boots it', () => {
    const boot = levelOf(guardian, 'boot');
    expect(read(boot.copy.arrival)).toEqual([
      'Rebased 2026',
      '@priya.raman, this is your year on GitLab, in fourteen levels.',
      'Reach the end to see what kind of builder you are.',
    ]);
    expect(tally(boot)).toBe('mount runner · ok · link gitlab · ok · load fy26 · 365 days · ok');
  });
});

describe('a short run', () => {
  const onTheCodeRoute = (figures: StoryFigures) => storyLevels(figures, context, archetype(figures, 'code'));
  const run = onTheCodeRoute(EDGE_CASES.nothingMerged);

  it('plays the places it has nothing for, even after falling back from merges, with no figure', () => {
    const figureless = (copy?: LevelCopyText) => (copy?.headline ?? []).every((phrase) => typeof phrase === 'string');
    const uncounted = run.filter(({ copy }) => figureless(copy.arrival) && figureless(copy.payoff)).map(({ id }) => id);
    expect(uncounted).toEqual(['boardwalk', 'duo-bay', 'beacons', 'achievements']);
    expect(read(run.find(({ id }) => id === 'boardwalk')?.copy.arrival)).toEqual([
      'A boardwalk across the water',
      'Walk it end to end.',
    ]);
  });

  it.each([
    ['a year with nothing merged', EDGE_CASES.nothingMerged],
    ['a year with one public comment', ROUTE_CASES.oneComment.figures],
  ])('toasts and announces no zero in %s', (_, figures) => {
    const levels = levelsOf(figures);
    const runKits = runKitsOf(levels, context);
    const said = levels.flatMap((story) => {
      const { build, route } = LEVEL_PLANS[story.id];
      return playLevel(build(story, context), route(), 60, { runKits }).events.flatMap((event) =>
        event.kind === 'toast' || event.kind === 'announce' ? [event.text] : [],
      );
    });
    expect(said.filter((line) => /\b0\b/.test(line))).toEqual([]);
  });

  it('counts every level, in the HUD and in Boot’s copy', () => {
    expect(run.map(({ hud }) => hud.total)).toEqual(Array(14).fill(14));
    expect(read(run[0]?.copy.arrival)[1]).toMatch(/, in fourteen levels\.$/);
  });

  it('never tells a zero in Your class’s counter line', () => {
    const yourClass = run.find(({ id }) => id === 'your-class');
    expect(yourClass && tally(yourClass)).toBe('103 reviews');
  });

  it('plays a year with nothing public in it as a private year, Day one after Boot, the rest a sample', () => {
    const empty: StoryFigures = {
      ...EDGE_CASES.nothingMerged,
      contributions: 0,
      activeDays: 0,
      dailyContributions: [],
      hourly: new Array(24).fill(0),
      longestStreak: null,
      uniqueCollaborators: 0,
      topCollaborators: [],
    };
    const levels = levelsOf(empty);
    expect(levels.map(({ name }) => name).slice(0, 2)).toEqual(['Boot', 'Day one']);
    expect(levels.map(({ hud }) => [hud.total, hud.sample !== undefined])).toEqual([
      [14, false],
      [14, false],
      ...Array(11).fill([14, true]),
      [14, false],
    ]);
  });
});

describe('Duo bay', () => {
  it('stands ready, citing no figure, for a reader Duo never reviewed for', () => {
    const duo = levelOf(guardian, 'duo-bay');
    expect([duo.code, duo.about, ...read(duo.copy.arrival)]).toEqual([
      'DUO/READY',
      'Duo reading your work first',
      'Duo works the bay',
      'Duo can read your work first. You still have the final say.',
    ]);
  });

  it('stands after First light once Duo reviewed one change, the singular in its copy', () => {
    const run = levelsOf({ ...guardian, duoReviewedMRs: 1 });
    expect(run.map(({ id }) => id).slice(3, 6)).toEqual(['glow-water', 'first-light', 'duo-bay']);
    const duo = levelOf({ ...guardian, duoReviewedMRs: 1 }, 'duo-bay');
    expect(read(duo.copy.arrival)).toEqual([
      '1 change reviewed with Duo',
      'Duo read it first.',
      'You still had the final say.',
    ]);
  });

  it('says the kit’s words at arrival and payoff, with the count it fills to', () => {
    const duo = levelOf(duoReviewed, 'duo-bay');
    expect(read(duo.copy.arrival)).toEqual([
      '42 changes reviewed with Duo',
      'Duo read them first.',
      'You still had the final say.',
    ]);
    expect(read(duo.copy.payoff)).toEqual([
      '42 times Duo read first',
      'Every one came back to you for the call.',
      'Reviewed by machine.',
      'Cleared by you.',
    ]);
    expect(duo.copy.counter).toEqual({ total: 42, unit: 'reviewed with Duo' });
  });
});

describe('the level copy', () => {
  it('boxes each headline’s key figure, at arrival and at payoff', () => {
    const headlines = Object.fromEntries(
      levelsOf(duoReviewed).map(({ id, copy }) => [id, [copy.arrival, copy.payoff].map((c) => c && keyed(c.headline))]),
    );
    expect(headlines).toEqual({
      boot: [['2026'], undefined],
      'first-commit': [[], undefined],
      boardwalk: [[], [34]],
      'glow-water': [[110], [110]],
      'duo-bay': [[42], [42]],
      'first-light': [['morning'], ['10 to 13']],
      camp: [['gitlab-rebased'], [18]],
      beacons: [[8], ['8 beacons']],
      'big-climb': [[], ['March']],
      'stilt-village': [['22 teammates'], [244]],
      complex: [['9 projects', '22 people'], ['9 projects']],
      canal: [['22 hours'], ['main']],
      achievements: [[], []],
      'your-class': [[], ['the Guardian']],
    });
  });

  it('dates First commit by the first merge, and calls it a merge request', () => {
    const first = levelOf(guardian, 'first-commit');
    expect(read(first.copy.arrival)).toEqual([
      'Your journey began on Jan 8',
      'Your first step was “Ship the next piece of gitlab-rebased”.',
      'Everything after traces back to it.',
    ]);
    expect(tally(first)).toBe('Merge request · day 8 of 365');
  });

  it('says the first merge was private rather than naming it', () => {
    const first = levelOf({ ...guardian, firstMergedTitle: null }, 'first-commit');
    expect(read(first.copy.arrival)).toEqual([
      'Your journey began on Jan 8',
      'Your first step was one merge request, in a private project.',
      'Everything after traces back to it.',
    ]);
  });

  it('cuts the first merge’s month and day into First commit’s stone', () => {
    expect(levelOf(guardian, 'first-commit').stone).toBe('01/08');
    expect(levelOf(FIXTURES.minimum.figures, 'first-commit').stone).toBe('10/02');
  });

  it('hands The big climb the merges of each month, one stone each', () => {
    expect(levelOf(guardian, 'big-climb').months).toEqual([2, 3, 8, 4, 3, 2, 1, 3, 4, 2, 1, 1]);
  });

  it('lays the Boardwalk with one plank per merged change', () => {
    const boardwalk = levelOf(guardian, 'boardwalk');
    expect(read(boardwalk.copy.arrival)).toEqual([
      'You shipped 34 changes',
      'Each one went through review and landed.',
      'One plank each, all the way across.',
    ]);
    expect(read(boardwalk.copy.payoff)).toEqual([
      'You shipped 34 changes',
      'Every one of them merged.',
      'Behind you, the way is lit.',
    ]);
    expect(boardwalk.copy.counter).toEqual({ total: 34, unit: 'planks laid' });
  });

  it('names the streak in Glow water with its month, and its article', () => {
    expect(read(levelOf(FIXTURES.artisan.figures, 'glow-water').copy.arrival)).toEqual([
      'You made 110 contributions',
      '110 days, two per light, with an 8-day streak in April.',
    ]);
    expect(read(levelOf(EDGE_CASES.fewDays, 'glow-water').copy.payoff)).toEqual([
      '18 days, one light each',
      '18 contributions.',
      'The 14 coral ones are your March streak, lit every day in a row.',
    ]);
  });

  it('names Glow water’s bundle in its copy once the days are bundled, so the coral agrees with the world', () => {
    const glow = levelOf(FIXTURES.maximum.figures, 'glow-water');
    expect([...read(glow.copy.arrival).slice(1), ...read(glow.copy.payoff)]).toEqual([
      '105 days, two per light, with a 97-day streak in February.',
      '105 days, two per light',
      '105 contributions.',
      'The coral lights are your 97-day February streak, lit every day in a row.',
    ]);
  });

  it('lights First light’s busiest three hours, and says how much of the year they hold', () => {
    const morning = levelOf(
      { ...guardian, hourly: Array.from({ length: 24 }, (_, hour) => (hour >= 8 && hour < 11 ? 10 : 1)) },
      'first-light',
    );
    expect(morning.code).toBe('CLK/AM');
    expect(read(morning.copy.arrival)).toEqual([
      'Your energy peaks in the morning',
      'A fresh start is when you make the most progress.',
      'The stones light up for the hours you were busiest.',
    ]);
    expect(read(morning.copy.payoff)).toEqual([
      'Most active 08 to 11',
      '59% of your year happened in these three hours.',
    ]);
    expect(tally(morning)).toBe('08 to 11 lit · your time');
    expect(read(morning.visitorCopy?.arrival)).toEqual([
      'Busiest 08 to 11',
      'On your clock, the stones light up for the hours this year was busiest.',
    ]);
    expect(morning.visitorCopy?.payoff).toEqual(morning.copy.payoff);
    expect(read(seenBy(morning, true).copy.arrival)[0]).toBe('Busiest 08 to 11');
    expect(seenBy(morning, false).copy).toEqual(morning.copy);
    expect(morning.hours).toEqual({ from: 8, to: 11 });
  });

  it('hands First light the evening’s hours when the evening is busiest', () => {
    const evening = levelOf(
      { ...guardian, hourly: Array.from({ length: 24 }, (_, hour) => (hour >= 21 ? 9 : 1)) },
      'first-light',
    );
    expect(evening.hours).toEqual({ from: 21, to: 24 });
    expect(evening.code).toBe('CLK/PM');
  });

  it('makes camp in the top project, against all of the reader’s merges', () => {
    const camp = levelOf(guardian, 'camp');
    expect(read(camp.copy.arrival)).toEqual([
      'You made camp in gitlab-rebased',
      '18 of your 34 changes happened here.',
    ]);
    expect(read(camp.copy.payoff)).toEqual([
      '18 of 34 changes landed here',
      'gitlab-rebased is where you did most of the year’s work.',
      'The rest went to other projects.',
    ]);
  });

  it('names a private camp without its name', () => {
    const camp = levelOf({ ...guardian, projectMerges: [{ name: null, merged: 34, path: null }] }, 'camp');
    expect(read(camp.copy.arrival)).toEqual([
      'You made camp in a private project',
      'Every one of your 34 changes happened here.',
    ]);
    expect(read(camp.copy.payoff)).toEqual([
      '34 of 34 changes landed here',
      'A private project is where you did most of the year’s work.',
    ]);
  });

  it('hangs the top project’s name on the camp sign, and leaves a private camp’s sign blank', () => {
    expect(levelOf(guardian, 'camp').sign).toBe('gitlab-rebased');
    expect(levelOf({ ...guardian, projectMerges: [{ name: null, merged: 34, path: null }] }, 'camp').sign).toBe('');
  });

  it('lights a beacon for each other project, says what its number counts, and names the busiest', () => {
    const beacons = levelOf(guardian, 'beacons');
    expect(read(beacons.copy.arrival)).toEqual([
      '8 more projects',
      'A beacon for each of them, numbered with the changes you merged there.',
      'gitlab burns brightest, with 5 changes.',
    ]);
    expect(read(beacons.copy.payoff)).toEqual([
      '8 beacons, all lit',
      'Every project you walked into this year, burning as tall as the work you left in it.',
    ]);
  });

  it('lights no beacon for a reader with one project, and keeps The complex as theirs', () => {
    expect(read(levelOf(FIXTURES.minimum.figures, 'beacons').copy.arrival)).toEqual([
      'Beacons on the ridge',
      'They light for each project you work on beyond your camp.',
    ]);
    expect(read(levelOf(FIXTURES.minimum.figures, 'complex').copy.payoff)).toEqual([
      'One project, all of it yours.',
      '1 person lit in the windows.',
    ]);
  });

  it('says what The big climb’s stones and letters stand for', () => {
    expect(read(levelOf(guardian, 'big-climb').copy.arrival)).toEqual([
      'Which month was your big climb?',
      'Twelve stones, January to December, each as tall as the changes you merged that month.',
      'The tallest is your big climb.',
    ]);
  });

  it('finds the big climb in the peak month, against the reader’s usual pace', () => {
    expect(read(levelOf(guardian, 'big-climb').copy.payoff)).toEqual([
      'Then came March, your big climb',
      '8 changes, 3.4× your usual pace.',
      'Every other month fits in its shadow.',
    ]);
  });

  it('lights Stilt village by exchanges, not reviews, the closest teammate’s house brightest', () => {
    const village = levelOf(guardian, 'stilt-village');
    expect(read(village.copy.arrival)).toEqual([
      'You worked with 22 teammates',
      '244 exchanges, each one a light in a window.',
      '@mkhalil got 64 of them.',
    ]);
    expect(read(village.copy.payoff)).toEqual([
      '244 exchanges, every window lit',
      'The brightest house is @mkhalil’s.',
    ]);
    expect(village.copy.counter).toEqual({ total: 244, unit: 'exchanges lit', per: 'five per window' });
  });

  it('links The complex’s projects and people', () => {
    const complex = levelOf(guardian, 'complex');
    expect(read(complex.copy.arrival)).toEqual([
      '9 projects. 22 people.',
      'All of it linked by what you shipped and reviewed.',
    ]);
    expect(read(complex.copy.payoff)).toEqual([
      '9 projects, one network',
      '22 people lit in the windows.',
      'Every line leads back to gitlab-rebased.',
    ]);
  });

  it('leads The complex’s lines back to a private top project without its name', () => {
    const complex = levelOf(
      { ...guardian, projectMerges: [{ name: null, merged: 18, path: null }, ...guardian.projectMerges.slice(1)] },
      'complex',
    );
    expect(read(complex.copy.payoff)[2]).toBe('Every line leads back to your top project.');
  });

  it('names the issues and comments along the way that linked The complex', () => {
    const linked = (issueCount: number, commentCount: number | null) =>
      read(levelOf({ ...guardian, issueCount, commentCount }, 'complex').copy.arrival)[1];

    expect(linked(84, 54)).toBe(
      'All of it linked by what you shipped and reviewed: 84 issues, 54 comments along the way.',
    );
    expect(linked(1, 1)).toBe('All of it linked by what you shipped and reviewed: 1 issue, 1 comment along the way.');
  });

  it('drops The complex’s clause for a figure withheld or never there, rather than a zero', () => {
    const linked = (issueCount: number, commentCount: number | null) =>
      read(levelOf({ ...guardian, issueCount, commentCount }, 'complex').copy.arrival)[1];

    expect(linked(84, null)).toBe('All of it linked by what you shipped and reviewed: 84 issues along the way.');
    expect(linked(0, 54)).toBe('All of it linked by what you shipped and reviewed: 54 comments along the way.');
    expect(linked(0, null)).toBe('All of it linked by what you shipped and reviewed.');
  });

  it('counts The complex’s other projects as they link, and counts nothing for a single project', () => {
    expect(levelOf(guardian, 'complex').copy.counter).toEqual({
      total: 8,
      unit: 'other projects linked to gitlab-rebased',
    });
    expect(levelOf(COMPLEX_CASES.crowded, 'complex').copy.counter).toEqual({
      total: 14,
      unit: 'busiest projects linked to lighthouse',
    });
    expect(levelOf(FIXTURES.minimum.figures, 'complex').copy.counter).toBeUndefined();
  });

  it('hands The complex its towers, one project each, and its people', () => {
    const { network } = levelOf(guardian, 'complex').place ?? {};
    expect(network).toMatchObject({ towers: 8, people: 22 });
    expect(network?.named).toEqual(levelOf(guardian, 'beacons').objects?.beacons);
    expect(levelOf(FIXTURES.minimum.figures, 'complex').place).toEqual({
      network: { towers: 0, people: 1, named: [] },
    });
    const named = levelOf(FIXTURES.maximum.figures, 'complex').place?.network?.named ?? [];
    expect(named.map(({ projects }) => projects)).toEqual(Array(14).fill(1));
  });

  it('says The canal’s merge time on arrival and again on main, and counts no branches', () => {
    const canal = levelOf(guardian, 'canal');
    expect(read(canal.copy.arrival)).toEqual([
      'You merge a change in about 22 hours',
      'That’s how long a typical merge request of yours stays open.',
      'Each pipe holds some of your 34 changes.',
    ]);
    expect(read(canal.copy.payoff)).toEqual([
      'Everything flows to main',
      'All 34 changes are on main.',
      'Half of them took under 22 hours.',
    ]);
    expect(tally(canal)).toBe('34 changes · 22 hours to main');
  });

  it('hands The canal its changes shared across the pipes, and no branch count', () => {
    const toasts = { each: { one: 'change merged', many: 'changes merged' }, done: 'Merged to main' };
    expect(levelOf(guardian, 'canal').place).toEqual({ canal: { branches: [6, 7, 7, 7, 7], toasts } });
    expect(levelOf({ ...guardian, totalMergedMRs: 3 }, 'canal').place).toEqual({
      canal: { branches: [0, 1, 0, 1, 1], toasts },
    });
  });
});

describe('the moments', () => {
  const payoffOf = (figures: StoryFigures, id: LevelId) => read(levelOf(figures, id).copy.payoff);

  it('ends Boardwalk’s payoff on the longest road', () => {
    expect(
      payoffOf({ ...guardian, longestRoad: { title: 'Rework the merge train', url: null, days: 41 } }, 'boardwalk'),
    ).toEqual([
      'You shipped 34 changes',
      'Every one of them merged.',
      'Behind you, the way is lit.',
      'The longest plank, “Rework the merge train”, took 41 days to lay.',
    ]);
  });

  it('says the longest road was private rather than naming it', () => {
    expect(payoffOf({ ...guardian, longestRoad: { title: null, url: null, days: 41 } }, 'boardwalk').at(-1)).toBe(
      'The longest plank took 41 days to lay, in a private project.',
    );
  });

  it('ends The big climb’s payoff on the pipeline marathon, its failed jobs dropped at zero', () => {
    const marathon = (title: string | null, failedJobs: number) =>
      payoffOf({ ...guardian, pipelineMarathon: { title, url: null, pipelines: 23, failedJobs } }, 'big-climb');

    expect(marathon('Rework the merge train', 4)).toEqual([
      'Then came March, your big climb',
      '8 changes, 3.4× your usual pace.',
      'Every other month fits in its shadow.',
      'Your steepest pitch: “Rework the merge train” ran 23 pipelines and 4 failed jobs, then it merged.',
    ]);
    expect(marathon('Rework the merge train', 1).at(-1)).toBe(
      'Your steepest pitch: “Rework the merge train” ran 23 pipelines and 1 failed job, then it merged.',
    );
    expect(marathon('Rework the merge train', 0).at(-1)).toBe(
      'Your steepest pitch: “Rework the merge train” ran 23 pipelines, then it merged.',
    );
    expect(marathon(null, 4).at(-1)).toBe(
      'Your steepest pitch ran 23 pipelines and 4 failed jobs in a private project, then it merged.',
    );
    expect(marathon(null, 0).at(-1)).toBe('Your steepest pitch ran 23 pipelines in a private project, then it merged.');
  });

  it('ends Stilt village’s payoff on the most discussed change', () => {
    const url = 'https://gitlab.example/gitlab-org/gitlab-rebased/-/merge_requests/9';
    const mostDiscussed = { title: 'Rework the merge train', url, comments: 17 };

    expect(payoffOf({ ...guardian, mostDiscussed }, 'stilt-village')).toEqual([
      '244 exchanges, every window lit',
      'The brightest house is @mkhalil’s.',
      'Your most-discussed change, “Rework the merge train”, drew 17 comments.',
    ]);
  });

  it('ends The complex’s payoff on the issue still open, a private one unnamed', () => {
    const stillOpen = (title: string | null) =>
      payoffOf({ ...guardian, stillOpen: { title, url: null, comments: 31 } }, 'complex');

    expect(stillOpen('Rethink how a runner picks its next job')).toEqual([
      '9 projects, one network',
      '22 people lit in the windows.',
      'Every line leads back to gitlab-rebased.',
      '“Rethink how a runner picks its next job” is still open, 31 comments in. Some lines are still being drawn.',
    ]);
    expect(stillOpen(null).at(-1)).toBe(
      'An issue in a private project is still open, 31 comments in. Some lines are still being drawn.',
    );
  });

  it('ends a payoff without a moment where there is none', () => {
    expect(levelOf({ ...guardian, longestRoad: null }, 'boardwalk').copy.payoff?.moment).toBeUndefined();
  });
});

describe('Your class', () => {
  it.each([
    ['minimum', 'artisan', 'You’re the Artisan'],
    ['sparse', 'engine', 'You’re the Engine'],
    ['maximum', 'engine', 'You’re the Engine'],
    ['guardian', 'guardian', 'You’re the Guardian'],
    ['mentor', 'mentor', 'You’re the Mentor'],
    ['engine', 'engine', 'You’re the Engine'],
    ['pioneer', 'pioneer', 'You’re the Pioneer'],
    ['refactorer', 'refactorer', 'You’re the Refactorer'],
    ['artisan', 'artisan', 'You’re the Artisan'],
  ] as const)('reads the %s reader by the archetype rule', (fixture, key, headline) => {
    const reading = levelOf(FIXTURES[fixture].figures, 'your-class');
    expect(reading.id === 'your-class' && reading.archetype.key).toBe(key);
    expect(read(reading.copy.payoff)[0]).toBe(headline);
  });

  it('carries the reading’s line, then the way out', () => {
    expect(read(levelOf(guardian, 'your-class').copy.payoff)).toEqual([
      'You’re the Guardian',
      'Nearly 3 in 4 of the changes you touched were someone else’s, and you looked after them.',
      'The way out is ahead.',
    ]);
    expect(tally(levelOf(guardian, 'your-class'))).toBe('103 reviews · 34 changes · 3.0 to 1');
  });

  it.each([
    [2, '2 reviews · 34 changes · 0.1 to 1'],
    [1, '1 review · 34 changes'],
  ])('prints reviews to changes only where the ratio reads as more than nothing, here %i of them', (reviews, line) => {
    expect(tally(levelOf({ ...guardian, totalReviewedMRs: reviews }, 'your-class'))).toBe(line);
  });

  it.each([
    ['mentor', 'You worked with 130 people across 190 changes.'],
    ['engine', 'You merged 1.5 changes for every day you were active.'],
    ['artisan', 'Your changes averaged 74 lines.'],
    ['refactorer', '31 of your 58 changes removed more than they added.'],
  ] as const)('reads the %s by the signal that made them one', (fixture, line) => {
    expect(read(levelOf(FIXTURES[fixture].figures, 'your-class').copy.payoff)[1]).toBe(line);
  });

  it('reads the strongest of the signals that need no lines when the run withheld the reader’s lines', () => {
    const reading = levelOf(linesWithheld(FIXTURES.guardian).figures, 'your-class');
    expect(reading).toMatchObject({ archetype: { key: 'guardian' }, code: 'CLS/GRD' });
    expect(read(reading.copy.payoff)).toEqual([
      'You’re the Guardian',
      'Nearly 3 in 4 of the changes you touched were someone else’s, and you looked after them.',
      'The way out is ahead.',
    ]);
  });

  it('drops a clause of the reading whose figure was withheld, rather than filling it', () => {
    const reading = levelOf({ ...FIXTURES.pioneer.figures, totalLinesDeleted: 0 }, 'your-class');
    expect(read(reading.copy.payoff)).toEqual(['You’re the Pioneer', 'The way out is ahead.']);
  });
});

describe('the objects a counting level draws', () => {
  const maximum = { ...FIXTURES.maximum.figures, duoReviewedMRs: 300 };

  it('lays one plank per change up to the ceiling, and its counter names no bundle', () => {
    const boardwalk = levelOf(guardian, 'boardwalk');
    expect(boardwalk.objects).toEqual({
      planks: {
        per: 1,
        count: 34,
        monthLines: [2, 5, 13, 17, 20, 22, 23, 26, 30, 32, 33],
        monthLabels: [
          'Jan · 2 changes',
          'Feb · 3 changes',
          'Mar · 8 changes',
          'Apr · 4 changes',
          'May · 3 changes',
          'Jun · 2 changes',
          'Jul · 1 change',
          'Aug · 3 changes',
          'Sep · 4 changes',
          'Oct · 2 changes',
          'Nov · 1 change',
        ],
      },
    });
    expect(spoken(counterLine(boardwalk.copy.counter, 20))).toBe('20 of 34 planks laid');
  });

  it('draws no month line where a year’s merges all fall in one month', () => {
    expect(levelOf(FIXTURES.minimum.figures, 'boardwalk').objects).toEqual({
      planks: { per: 1, count: 1, monthLines: [], monthLabels: [] },
    });
  });

  it('bundles a heavy year’s planks so the boardwalk stays walkable, and the counter names the bundle', () => {
    const boardwalk = levelOf({ ...guardian, totalMergedMRs: 390 }, 'boardwalk');
    expect(boardwalk.objects?.planks).toMatchObject({ per: 10, count: 39 });
    expect(spoken(counterLine(boardwalk.copy.counter, 37))).toBe('37 of 390 changes, ten per plank');
  });

  it('picks the bundle per level, not for the whole run', () => {
    const objects = Object.fromEntries(
      levelsOf(maximum).flatMap(({ id, objects }) => (objects ? [[id, objects]] : [])),
    );
    expect(objects).toEqual({
      boardwalk: {
        planks: expect.objectContaining({ per: 25, count: 55, monthLines: [5, 9, 17, 22, 26, 30, 34, 38, 43, 48, 52] }),
      },
      'glow-water': { lights: { per: 2, count: 53 } },
      'duo-bay': { letters: { per: 5, count: 60 } },
      camp: { blocks: { per: 50, count: 28, lit: 12 } },
      beacons: expect.objectContaining({ pillars: { per: 5, count: 12 } }),
      'stilt-village': expect.objectContaining({ houses: { per: 1, count: 9 } }),
      achievements: { frames: [] },
    });
  });

  it('names each level’s bundle in its counter line on the maximum year', () => {
    const lines = Object.fromEntries(
      levelsOf(maximum).map(({ id, copy }) => [id, spoken(counterLine(copy.counter, 1))]),
    );
    expect(lines).toMatchObject({
      boardwalk: '1 of 1,362 changes, twenty-five per plank',
      'glow-water': '1 of 105 days, two per light',
      'duo-bay': '1 of 300 reviewed with Duo, five per letter',
      camp: '1 of 590 lit here, fifty per block',
      beacons: '1 of 59 projects, five per beacon',
      'big-climb': '1 of 12 months read',
      canal: '1 of 1,362 changes merged',
    });
  });

  it('gives every house its windows under one bundle, picked from the busiest house', () => {
    const topCollaborators = [
      { username: 'ada', exchanges: 40 },
      { username: 'lin', exchanges: 16 },
      { username: 'kai', exchanges: 3 },
    ];
    const village = levelOf({ ...guardian, topCollaborators }, 'stilt-village');
    expect(village.objects).toMatchObject({ houses: { per: 1, count: 3 }, windows: { per: 5, counts: [8, 4, 1] } });
    expect(spoken(counterLine(village.copy.counter, 9))).toBe('9 of 59 exchanges lit, five per window');
  });

  const forty = Array.from({ length: 40 }, (_, index) => ({ username: `teammate${index}`, exchanges: 40 - index }));

  it('names the year’s exchanges with forty teammates, and counts the lights of the twenty-four it houses', () => {
    const village = levelOf({ ...guardian, uniqueCollaborators: 40, topCollaborators: forty }, 'stilt-village');
    expect(village.objects).toMatchObject({
      houses: { per: 1, count: 24 },
      windows: { per: 5, counts: [8, 8, 8, 8, 8, 7, 7, 7, 7, 7, 6, 6, 6, 6, 6, 5, 5, 5, 5, 5, 4, 4, 4, 4] },
    });
    expect(village.code).toBe('RV/820');
    expect(read(village.copy.arrival)).toEqual([
      'You worked with 40 teammates',
      '820 exchanges, the 24 you worked with most each in a house.',
      '@teammate0 got 40 of them.',
    ]);
    expect(read(village.copy.payoff)[0]).toBe('820 exchanges, your 24 closest lit');
    expect(spoken(counterLine(village.copy.counter, 0))).toBe(
      '0 of 684 exchanges with your 24 closest lit, five per window',
    );
  });

  it('reads a village of exactly twenty-four teammates as one that houses them all', () => {
    const village = levelOf(
      { ...guardian, uniqueCollaborators: 24, topCollaborators: forty.slice(0, 24) },
      'stilt-village',
    );
    expect(village.code).toBe('RV/684');
    expect(read(village.copy.arrival)).toEqual([
      'You worked with 24 teammates',
      '684 exchanges, each one a light in a window.',
      '@teammate0 got 40 of them.',
    ]);
    expect(read(village.copy.payoff)[0]).toBe('684 exchanges, every window lit');
    expect(spoken(counterLine(village.copy.counter, 0))).toBe('0 of 684 exchanges lit, five per window');
  });

  it('names each house for one teammate and links their profile, the twenty-fifth closest on no house', () => {
    const village = runPlan(
      { ...guardian, uniqueCollaborators: 40, topCollaborators: forty },
      { ...context, instanceUrl: FIXTURE_INSTANCE },
    ).levels.find(({ id }) => id === 'stilt-village');
    const teammates = village?.objects?.teammates ?? [];
    expect(teammates).toHaveLength(24);
    expect(teammates.slice(0, 2)).toEqual([
      { username: 'teammate0', exchanges: 40, href: 'https://gitlab.example/teammate0' },
      { username: 'teammate1', exchanges: 39, href: 'https://gitlab.example/teammate1' },
    ]);
    expect(teammates.map(({ username }) => username)).not.toContain('teammate24');
  });

  it('labels each month line of the Boardwalk for the month that ends there, on a bundled year too', () => {
    const planks = levelOf({ ...guardian, totalMergedMRs: 390 }, 'boardwalk').objects?.planks;
    expect(planks?.monthLabels).toHaveLength(planks?.monthLines.length ?? -1);
  });

  it('names the closest teammate for the brightest house in Stilt village', () => {
    expect(levelOf(guardian, 'stilt-village').closest).toEqual({ username: 'mkhalil', exchanges: 64 });
  });

  it('keeps one window per exchange while the busiest house fits', () => {
    const topCollaborators = [
      { username: 'ada', exchanges: 16 },
      { username: 'lin', exchanges: 2 },
    ];
    const village = levelOf({ ...guardian, topCollaborators }, 'stilt-village');
    expect(village.objects).toMatchObject({ houses: { per: 1, count: 2 }, windows: { per: 1, counts: [16, 2] } });
    expect(spoken(counterLine(village.copy.counter, 18))).toBe('18 of 18 exchanges lit');
  });

  it('raises a beacon for each other project, named for it and as tall as its changes', () => {
    expect(levelOf(guardian, 'beacons').objects?.beacons).toEqual([
      { name: 'gitlab', merged: 5, projects: 1 },
      { name: 'gitlab-ui', merged: 3, projects: 1 },
      { name: 'gitlab-docs', merged: 2, projects: 1 },
      { name: 'gitlab-svgs', merged: 2, projects: 1 },
      { name: 'gitlab-development-kit', merged: 1, projects: 1 },
      { name: 'handbook', merged: 1, projects: 1 },
      { name: 'pajamas', merged: 1, projects: 1 },
      { name: 'pajamas-adoption-scanner', merged: 1, projects: 1 },
    ]);
  });

  it('gathers a wide year’s projects into beacons of the bundle, each named for its busiest', () => {
    const beacons = levelOf(maximum, 'beacons').objects?.beacons ?? [];
    expect(beacons).toHaveLength(12);
    expect(beacons[0]).toEqual({ name: 'gitlab', merged: 483, projects: 5 });
    expect(beacons.at(-1)).toEqual({ name: 'secret-detection', merged: 4, projects: 4 });
  });

  it('bundles nothing on a level whose list sizes its objects rather than counts them', () => {
    expect(levelOf(maximum, 'big-climb').objects).toBeUndefined();
    expect(levelOf(maximum, 'complex').objects).toBeUndefined();
  });
});

describe('Glow water’s buds', () => {
  const daily = (active: Record<number, number>) => Array.from({ length: 365 }, (_, day) => active[day] ?? 0);

  it('sets one bud on each real active day, the longest streak marked for coral', () => {
    const figures = {
      ...guardian,
      contributions: 9,
      activeDays: 5,
      dailyContributions: daily({ 0: 1, 5: 2, 6: 3, 7: 1, 40: 2 }),
      longestStreak: { days: 3, from: '2026-01-06', to: '2026-01-08' },
    };
    expect(levelOf(figures, 'glow-water').place?.glow?.buds).toEqual([
      { day: 0, units: 1, streak: false },
      { day: 5, units: 1, streak: true },
      { day: 6, units: 1, streak: true },
      { day: 7, units: 1, streak: true },
      { day: 40, units: 1, streak: false },
    ]);
  });

  it('marks no streak too short for the copy to name', () => {
    const figures = {
      ...guardian,
      contributions: 2,
      activeDays: 2,
      dailyContributions: daily({ 10: 1, 11: 1 }),
      longestStreak: { days: 2, from: '2026-01-11', to: '2026-01-12' },
    };
    expect(levelOf(figures, 'glow-water').place?.glow?.buds.map(({ streak }) => streak)).toEqual([false, false]);
  });

  it('bundles the active days in order, a bud for each bundle, coral where it holds a streak day', () => {
    const active = Object.fromEntries(Array.from({ length: 61 }, (_, i) => [i * 2, 1]));
    const figures = {
      ...guardian,
      contributions: 61,
      activeDays: 61,
      dailyContributions: daily(active),
      longestStreak: { days: 3, from: '2026-01-05', to: '2026-01-07' },
    };
    const buds = levelOf(figures, 'glow-water').place?.glow?.buds ?? [];
    expect(buds).toHaveLength(31);
    expect(buds.slice(0, 3)).toEqual([
      { day: 0, units: 2, streak: false },
      { day: 4, units: 2, streak: true },
      { day: 8, units: 2, streak: false },
    ]);
    expect(buds.at(-1)).toEqual({ day: 120, units: 1, streak: false });
  });
});

describe('a year with no merge', () => {
  const { designer } = COLLABORATION_CASES;

  const planOf = ({ subject, figures }: StoryFixture) =>
    runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR });

  const placeOf = (year: StoryFixture, id: LevelId): StoryLevel => {
    const found = planOf(year).levels.find((level) => level.id === id);
    if (!found) throw new Error(`${id} is not in the run`);
    return found;
  };

  const withPrivateWork = ({ subject, sources }: StoryFixture, privateContributions: number): StoryFixture => {
    const contributions = {
      publicContributions: sources.contributions?.publicContributions ?? [],
      privateContributions: Array.from({ length: privateContributions }, () => ({
        createdAt: `${FIXTURE_YEAR}-05-04T10:00:00Z`,
        action: 'commented' as const,
      })),
    };
    const year = { ...sources, contributions, username: subject.username, joinedAt: subject.joinedAt };
    return {
      subject,
      sources: { ...sources, contributions },
      figures: storyFigures(storyYear(year, FIXTURE_YEAR, { diffStats: true }, READ_ON)),
    };
  };

  const everyWord = (level: StoryLevel): string[] => [
    level.name,
    ...read(level.copy.arrival),
    ...read(level.copy.payoff),
    tally(level),
    level.copy.counter ? spoken(counterLine(level.copy.counter, 0)) : '',
  ];

  it('plays a designer’s year with no merge through main’s two nights, on the work the year has', () => {
    expect(planOf(designer).levels.map(({ name }) => name)).toEqual([
      'Boot',
      'First contribution',
      'Boardwalk',
      'Glow water',
      'First light',
      'Duo bay',
      'Stilt village',
      'Camp',
      'Beacons',
      'The big climb',
      'The complex',
      'The canal',
      'The workshop',
      'Your class',
    ]);
  });

  it.each([
    ['a designer with no merge', designer],
    ['a product manager with no merge request', ROUTE_CASES.productManager],
  ])('says builder, commit, merge or change nowhere in the run of %s', (_, year) => {
    const words = planOf(year).levels.flatMap(everyWord);
    expect(words.filter((line) => /builder|commit|merged|\bmerges?\b(?! request)|\bchanges?\b/i.test(line))).toEqual(
      [],
    );
  });

  it.each([
    ['a designer with no merge', designer],
    ['a product manager with no merge request', ROUTE_CASES.productManager],
  ])('toasts and announces builder, commit, merge, main or change nowhere in the run of %s', (_, year) => {
    const context = { reader: year.subject, gitlabYear: FIXTURE_YEAR };
    const { levels } = planOf(year);
    const runKits = runKitsOf(levels, context);
    const said = levels.flatMap((story) => {
      const { build, route } = LEVEL_PLANS[story.id];
      return playLevel(build(story, context), route(), 60, { runKits }).events.flatMap((event) =>
        event.kind === 'toast' || event.kind === 'announce' ? [event.text] : [],
      );
    });
    expect(said.filter((line) => /builder|commit|merge|\bmain\b|\bchanges?\b/i.test(line))).toEqual([]);
  });

  it('boots a collaborator, not a builder', () => {
    expect(read(placeOf(designer, 'boot').copy.arrival)).toEqual([
      'Rebased 2026',
      '@mira.castellanos, this is your year on GitLab, in fourteen levels.',
      'Reach the end to see what kind of collaborator you are.',
    ]);
  });

  it('dates the first place by the year’s first contribution, naming what it was and where', () => {
    const first = placeOf(designer, 'first-commit');
    expect(first).toMatchObject({ name: 'First contribution', code: 'EVT/DAY-001', stone: '01/01' });
    expect(read(first.copy.arrival)).toEqual([
      'Your year began on Jan 1',
      'Your first step was a comment in harbor-docs.',
      'Everything after traces back to it.',
    ]);
    expect(tally(first)).toBe('Comment · day 1 of 365 · harbor-docs');
  });

  it('lays the Boardwalk with the year’s comments, a month line where each month ends', () => {
    const boardwalk = placeOf(designer, 'boardwalk');
    expect(read(boardwalk.copy.payoff)).toEqual([
      'You left 500 comments',
      'That’s how the work got decided.',
      'Behind you, the way is lit.',
    ]);
    expect(boardwalk.objects).toEqual({
      planks: expect.objectContaining({ per: 10, count: 50, monthLines: [4, 7, 13, 17, 21, 25, 26, 29, 36, 41, 46] }),
    });
    expect(spoken(counterLine(boardwalk.copy.counter, 120))).toBe('120 of 500 comments, ten per plank');
  });

  it('makes camp in the project with the most contributions', () => {
    const camp = placeOf(designer, 'camp');
    expect(camp).toMatchObject({ sign: 'lantern-ui', code: 'BASE/220' });
    expect(read(camp.copy.arrival)).toEqual([
      'You made camp in lantern-ui',
      '220 of your 654 contributions happened here.',
    ]);
  });

  it('lights a beacon for every other project, each labelled with its contributions', () => {
    const beacons = placeOf(designer, 'beacons');
    expect(read(beacons.copy.arrival)).toEqual([
      '7 more projects',
      'A beacon for each of them, numbered with the contributions you made there.',
      'harbor-docs burns brightest, with 192 contributions.',
    ]);
    expect(beacons.noun).toMatchObject({ one: 'contribution', many: 'contributions' });
    expect(beacons.objects?.beacons?.map(({ name, merged }) => [name, merged])).toEqual([
      ['harbor-docs', 192],
      ['orchard', 95],
      ['tidewater-api', 62],
      ['meadow-cli', 39],
      ['quarry', 25],
      ['kiln', 13],
      ['signal-garden', 8],
    ]);
  });

  it('ranks Camp and Beacons by public contributions alone, however much private work a fork counts', () => {
    const forked = withPrivateWork(designer, 900);
    expect(forked.figures.contributions).toBe(1554);
    expect(read(placeOf(forked, 'camp').copy.arrival)).toEqual(read(placeOf(designer, 'camp').copy.arrival));
    expect(placeOf(forked, 'beacons').objects).toEqual(placeOf(designer, 'beacons').objects);
  });

  it('raises The big climb’s stones by the contributions of each month', () => {
    const climb = placeOf(designer, 'big-climb');
    expect(climb.months?.reduce((sum, count) => sum + count, 0)).toBe(654);
    expect(read(climb.copy.payoff)).toEqual([
      'Then came September, your big climb',
      '79 contributions, 1.5× your usual pace.',
      'Every other month fits in its shadow.',
    ]);
  });

  it('links The complex by projects and people, with the issues and approvals along the way', () => {
    const complex = placeOf(designer, 'complex');
    expect(read(complex.copy.arrival)).toEqual([
      '8 projects. 11 people.',
      'All of it linked by the conversations you were in: 25 issues, 80 approvals along the way.',
    ]);
    expect(complex.place?.network).toMatchObject({ towers: 7, people: 11 });
  });

  it('ends The complex on the issue still open, and Boardwalk and The big climb on no merge request', () => {
    const remembered = {
      ...designer,
      figures: {
        ...designer.figures,
        longestRoad: { title: 'Tidy the docs nav', url: null, days: 41 },
        pipelineMarathon: { title: 'Tidy the docs nav', url: null, pipelines: 23, failedJobs: 4 },
        stillOpen: { title: 'Audit focus rings on dark backgrounds', url: null, comments: 31 },
      },
    };
    expect(placeOf(remembered, 'boardwalk').copy.payoff?.moment).toBeUndefined();
    expect(placeOf(remembered, 'big-climb').copy.payoff?.moment).toBeUndefined();
    expect(read(placeOf(remembered, 'complex').copy.payoff).at(-1)).toBe(
      '“Audit focus rings on dark backgrounds” is still open, 31 comments in. Some lines are still being drawn.',
    );
  });

  it('pours the year’s contributions into The canal, about so many a month', () => {
    const canal = placeOf(designer, 'canal');
    expect(read(canal.copy.arrival)).toEqual([
      'Your work flowed every month',
      'Each pipe holds some of your 654 contributions.',
    ]);
    expect(read(canal.copy.payoff)).toEqual([
      '654 contributions, one canal',
      'About 55 a month, all flowing the same way.',
      'September ran deepest.',
    ]);
    expect(canal.place?.canal).toEqual({
      branches: [130, 131, 131, 131, 131],
      toasts: { each: { one: 'contribution poured in', many: 'contributions poured in' }, done: 'Every pipe open' },
    });
  });

  it('names the months the canal ran dry rather than claiming every month', () => {
    expect(read(placeOf(ROUTE_CASES.productManager, 'canal').copy.arrival)[0]).toBe(
      'Your work flowed in 10 of 12 months',
    );
  });

  it.each([
    ['guardian', 'approvals', 'issues and MRs opened'],
    ['mentor', 'people', 'comments and approvals'],
    ['engine', 'contributions', 'active days'],
    ['pioneer', 'issues and MRs opened', 'contributions'],
    ['refactorer', 'issues and MRs closed', 'contributions'],
    ['artisan', 'designs', 'contributions'],
  ] as const)('tallies a %s by the two figures its collaboration signal was read from', (key, over, under) => {
    const reading = { key, title: 'The One', readOn: 'collaboration' } as const;
    const levels = storyLevels(designer.figures, { reader: designer.subject, gitlabYear: FIXTURE_YEAR }, reading);
    const level = levels.find(({ id }) => id === 'your-class');
    expect(level?.id === 'your-class' && level.tallies?.map(({ noun }) => noun.many)).toEqual([over, under]);
  });

  it('tallies the designer’s Your class by the signal their archetype was read from', () => {
    const { archetype, levels } = planOf(designer);
    const yourClass = levels.find(({ id }) => id === 'your-class');
    expect(archetype).toMatchObject({ key: 'artisan', readOn: 'collaboration' });
    expect(yourClass && tally(yourClass)).toBe('40 designs · 654 contributions · 6%');
  });

  const shareTally = (figures: StoryFigures, key: ArchetypeKey) => {
    const reading = { key, title: 'The One', readOn: 'collaboration' } as const;
    const levels = storyLevels(figures, { reader: designer.subject, gitlabYear: FIXTURE_YEAR }, reading);
    const level = levels.find(({ id }) => id === 'your-class');
    return level ? tally(level) : '';
  };

  it.each([
    ['pioneer', { issueOpened: 30, commented: 270 }, '30 issues and MRs opened · 300 contributions · 10%'],
    ['refactorer', { issueClosed: 3, commented: 297 }, '3 issues and MRs closed · 300 contributions · 1%'],
    ['artisan', { design: 1, commented: 299 }, '1 design · 300 contributions'],
  ] as const)(
    'tallies the share a %s is read from as a percentage, and leaves out one that rounds to 0%',
    (key, by, line) => {
      expect(shareTally({ ...designer.figures, contributionsBy: by }, key)).toBe(line);
    },
  );
});

describe('the links of a run', () => {
  const linkedRun = (figures: StoryFigures) => runPlan(figures, { ...context, instanceUrl: FIXTURE_INSTANCE }).levels;
  const linksIn = (copy: LevelCopyText | undefined): string[] => {
    if (!copy) return [];
    const { headline, body, moment = [] } = shownCopy(copy);
    return [headline, ...body, moment]
      .flatMap(linkRuns)
      .flatMap(({ href, phrases }) => (href ? [`${spoken(phrases)} → ${href}`] : []));
  };
  const links = (figures: StoryFigures) =>
    Object.fromEntries(
      linkedRun(figures)
        .map(({ id, copy }) => [id, [...linksIn(copy.arrival), ...linksIn(copy.payoff)]] as const)
        .filter(([, found]) => found.length > 0),
    );
  const named = { ...guardian, projectMerges: [{ name: null, merged: 18, path: null }, ...guardian.projectMerges] };

  it('links each name that stands for one public thing to its page, and nothing that counts many', () => {
    expect(links(guardian)).toEqual({
      boot: ['@priya.raman → https://gitlab.example/priya.raman'],
      'first-commit': [
        '“Ship the next piece of gitlab-rebased” → https://gitlab.example/gitlab-org/gitlab-rebased/-/merge_requests/1',
      ],
      camp: [
        'gitlab-rebased → https://gitlab.example/gitlab-org/gitlab-rebased',
        'gitlab-rebased → https://gitlab.example/gitlab-org/gitlab-rebased',
      ],
      beacons: ['gitlab → https://gitlab.example/gitlab-org/gitlab'],
      'stilt-village': ['@mkhalil → https://gitlab.example/mkhalil', '@mkhalil → https://gitlab.example/mkhalil'],
      complex: ['gitlab-rebased → https://gitlab.example/gitlab-org/gitlab-rebased'],
    });
  });

  it('links no private record, naming it without a page', () => {
    const privately = { ...named, firstMergedTitle: null, firstMergedUrl: null };
    expect(links(privately)).toEqual({
      boot: ['@priya.raman → https://gitlab.example/priya.raman'],
      beacons: ['gitlab-rebased → https://gitlab.example/gitlab-org/gitlab-rebased'],
      'stilt-village': ['@mkhalil → https://gitlab.example/mkhalil', '@mkhalil → https://gitlab.example/mkhalil'],
    });
  });

  it('links no private project named first among the beacons', () => {
    const privateFirst = {
      ...guardian,
      projectMerges: [
        ...guardian.projectMerges.slice(0, 1),
        { name: null, merged: 6, path: null },
        ...guardian.projectMerges.slice(1),
      ],
    };
    expect(links(privateFirst).beacons).toBeUndefined();
  });

  it('links the projects a year with no merge names by contributions to their pages', () => {
    const { designer } = COLLABORATION_CASES;
    const levels = runPlan(designer.figures, {
      reader: designer.subject,
      gitlabYear: FIXTURE_YEAR,
      instanceUrl: FIXTURE_INSTANCE,
    }).levels;
    const found = Object.fromEntries(
      levels
        .filter(({ id }) => ['first-commit', 'camp', 'beacons', 'complex'].includes(id))
        .map(({ id, copy }) => [id, [...linksIn(copy.arrival), ...linksIn(copy.payoff)]]),
    );
    expect(found).toEqual({
      'first-commit': ['harbor-docs → https://gitlab.example/gitlab-org/harbor-docs'],
      camp: [
        'lantern-ui → https://gitlab.example/gitlab-org/lantern-ui',
        'lantern-ui → https://gitlab.example/gitlab-org/lantern-ui',
      ],
      beacons: ['harbor-docs → https://gitlab.example/gitlab-org/harbor-docs'],
      complex: ['lantern-ui → https://gitlab.example/gitlab-org/lantern-ui'],
    });
  });

  it('links no project the beacons bundle with others', () => {
    expect(
      linkedRun(FIXTURES.maximum.figures).find(({ id }) => id === 'beacons')?.objects?.pillars?.per,
    ).toBeGreaterThan(1);
    expect(links(FIXTURES.maximum.figures).beacons).toBeUndefined();
  });

  const MERGED = 'state=merged&author_username=priya.raman&merged_after=2026-01-01&merged_before=2027-01-01';
  const along = (levels: readonly StoryLevel[]) =>
    Object.fromEntries(
      levels
        .map(({ id, signHref, objects, place }) => {
          const rows = [
            ...(objects?.beacons ?? []),
            ...(objects?.teammates ?? []),
            ...(place?.network?.named ?? []),
            ...(signHref ? [{ href: signHref }] : []),
          ];
          return [id, rows.flatMap(({ href }) => (href ? [href] : []))] as const;
        })
        .filter(([, found]) => found.length > 0),
    );

  it('links each public project the run names along the way to the reader’s merged changes in it that year', () => {
    const found = along(linkedRun(guardian));
    expect(found.camp).toEqual([`https://gitlab.example/gitlab-org/gitlab-rebased/-/merge_requests?${MERGED}`]);
    expect(found.beacons?.[0]).toBe(`https://gitlab.example/gitlab-org/gitlab/-/merge_requests?${MERGED}`);
    expect(found.beacons).toHaveLength(8);
    expect(found.complex).toEqual(found.beacons);
    expect(found['stilt-village']?.slice(0, 2)).toEqual([
      'https://gitlab.example/mkhalil',
      'https://gitlab.example/jbrennan',
    ]);
  });

  it('links no private project along the way, no project an object bundles with others, and every tower', () => {
    expect(along(linkedRun(named)).camp).toBeUndefined();
    const privateBeacon = {
      ...guardian,
      projectMerges: [
        guardian.projectMerges[0],
        { name: null, merged: 6, path: null },
        ...guardian.projectMerges.slice(1),
      ],
    } as StoryFigures;
    const run = linkedRun(privateBeacon);
    const beacons = run.find(({ id }) => id === 'beacons')?.objects?.beacons;
    expect(beacons?.[0]).toEqual({ name: null, merged: 6, projects: 1 });
    expect(along(run).beacons).toHaveLength(8);
    expect(run.find(({ id }) => id === 'complex')?.place?.network?.named?.[0]).toEqual(beacons?.[0]);

    const bundled = along(linkedRun(FIXTURES.maximum.figures));
    expect(bundled.beacons).toBeUndefined();
    expect(bundled.complex).toHaveLength(14);
  });

  it('links nothing along the way without an instance to link to', () => {
    expect(along(runPlan(guardian, context).levels)).toEqual({});
  });

  it('links the projects a year with no merge names along the way to their pages', () => {
    const { designer } = COLLABORATION_CASES;
    const found = along(
      runPlan(designer.figures, { reader: designer.subject, gitlabYear: FIXTURE_YEAR, instanceUrl: FIXTURE_INSTANCE })
        .levels,
    );
    expect(found.camp).toEqual(['https://gitlab.example/gitlab-org/lantern-ui']);
    expect(found.beacons?.[0]).toBe('https://gitlab.example/gitlab-org/harbor-docs');
    expect(found.complex).toEqual(found.beacons);
  });

  const monthsOn = (figures: StoryFigures, instanceUrl?: string) => {
    const planks = runPlan(figures, { ...context, instanceUrl }).levels.find(({ id }) => id === 'boardwalk')?.objects
      ?.planks;
    return (planks?.monthLabels ?? []).map((label, k) => [label, planks?.monthHrefs?.[k] ?? null]);
  };
  const mergedOn = (path: string | null, day: string, count: number) =>
    Array.from({ length: count }, (_, index) => ({
      projectId: path ?? 'private',
      totalLinesAdded: 0,
      totalLinesDeleted: 0,
      createdAt: `${day}T08:00:00Z`,
      mergedAt: `${day}T12:00:00Z`,
      pipelineCount: null,
      failedJobCount: null,
      ...(path && {
        projectName: path.split('/').at(-1) ?? path,
        projectFullPath: path,
        title: `Merge ${index} into ${path}`,
        webUrl: `${FIXTURE_INSTANCE}/${path}/-/merge_requests/${index + 1}`,
        reviewerUsernames: [],
        commitCounts: [],
        commentCounts: [],
      }),
    }));
  const spreadOver = (merges: ReturnType<typeof mergedOn>[]): StoryFigures => {
    const all = merges.flat();
    const year = {
      authoredMergeRequests: {
        publicMergeRequests: all.filter(
          (mr) => 'projectFullPath' in mr,
        ) as StorySources['authoredMergeRequests']['publicMergeRequests'],
        privateMergeRequests: all.filter((mr) => !('projectFullPath' in mr)),
      },
      reviewedMergeRequests: { publicMergeRequests: [], privateMergeRequests: [] },
      issues: { publicIssues: [], privateIssues: [] },
      epics: { publicEpics: [], privateEpics: [] },
      username: context.reader.username,
      joinedAt: context.reader.joinedAt,
    };
    return storyFigures(storyYear(year, FIXTURE_YEAR, { diffStats: true }, READ_ON));
  };
  const MONTH_OF = (from: string, to: string) =>
    `https://gitlab.example/groups/gitlab-org/-/merge_requests?state=merged&author_username=priya.raman&merged_after=${from}&merged_before=${to}`;

  it('links each month line to the reader’s merged changes that month in the group they merged most into', () => {
    const spread = spreadOver([
      mergedOn('gitlab-org/gitlab', '2026-01-12', 3),
      mergedOn(null, '2026-02-10', 1),
      mergedOn('gitlab-org/gitlab-ui', '2026-03-04', 2),
      mergedOn('gitlab-com/www', '2026-03-20', 1),
      mergedOn('gitlab-com/www', '2026-05-07', 2),
      mergedOn('priya.raman/dotfiles', '2026-06-15', 7),
      mergedOn('gitlab-org/gitlab', '2026-07-01', 1),
    ]);
    expect(monthsOn(spread, FIXTURE_INSTANCE)).toEqual([
      ['Jan · 3 changes', MONTH_OF('2026-01-01', '2026-02-01')],
      ['Feb · 1 change', null],
      ['Mar · 3 changes · 2 in gitlab-org', MONTH_OF('2026-03-01', '2026-04-01')],
      ['May · 2 changes', null],
      ['Jun · 7 changes', null],
    ]);
  });

  it('links no month without an instance to link to, nor in a year read on its comments', () => {
    const { designer } = COLLABORATION_CASES;
    expect(monthsOn(guardian).every(([, href]) => href === null)).toBe(true);
    expect(
      runPlan(designer.figures, {
        reader: designer.subject,
        gitlabYear: FIXTURE_YEAR,
        instanceUrl: FIXTURE_INSTANCE,
      }).levels.find(({ id }) => id === 'boardwalk')?.objects?.planks,
    ).not.toHaveProperty('monthHrefs');
  });

  it('links each public moment’s title to its merge request or issue', () => {
    const moments = links(MOMENT_CASES.public);
    expect([moments.boardwalk, moments['big-climb'], moments['stilt-village']?.at(-1), moments.complex]).toEqual([
      [
        '“Ship the next piece of pajamas-adoption-scanner” → https://gitlab.example/gitlab-org/pajamas-adoption-scanner/-/merge_requests/1',
      ],
      ['“Ship the next piece of gitlab-rebased” → https://gitlab.example/gitlab-org/gitlab-rebased/-/merge_requests/1'],
      '“Ship the next piece of gitlab-rebased” → https://gitlab.example/gitlab-org/gitlab-rebased/-/merge_requests/1',
      [
        'gitlab-rebased → https://gitlab.example/gitlab-org/gitlab-rebased',
        '“Rethink how a runner picks its next job” → https://gitlab.example/gitlab-org/gitlab-rebased/-/issues/1',
      ],
    ]);
  });

  it('links no private moment', () => {
    const moments = links(MOMENT_CASES.private);
    expect([moments.boardwalk, moments['big-climb'], moments.complex]).toEqual([undefined, undefined, undefined]);
  });

  it('links the contributor level to the contributor platform', () => {
    expect(links(ACHIEVEMENT_CASES.journey).achievements).toEqual([
      'Level 3 Contributor → https://contributors.gitlab.com',
      'Level 3 Contributor → https://contributors.gitlab.com',
    ]);
  });

  it('keeps the caption reading as it did, link or none', () => {
    const read = (levels: StoryLevel[]) => levels.map(({ copy }) => [copy.arrival, copy.payoff].map(spokenCopy));
    const spokenCopy = (copy: LevelCopyText | undefined) =>
      copy ? [...shownCopy(copy).body, shownCopy(copy).headline].map(spoken) : [];
    expect(read(linkedRun(guardian))).toEqual(read(levelsOf(guardian)));
  });
});

describe('what a level is about', () => {
  const EVERY_LEVEL: Record<LevelId, true> = {
    boot: true,
    'first-commit': true,
    boardwalk: true,
    'glow-water': true,
    'duo-bay': true,
    'first-light': true,
    camp: true,
    beacons: true,
    'big-climb': true,
    'stilt-village': true,
    complex: true,
    canal: true,
    achievements: true,
    'your-class': true,
  };
  const years: StoryFixture[] = [
    ...[FIXTURES, ROUTE_CASES, COLLABORATION_CASES].flatMap(Object.values),
    ...[DUO_CASES, ACHIEVEMENT_CASES].flatMap(Object.values).map((figures) => ({ ...FIXTURES.guardian, figures })),
  ];
  const played = years.flatMap(
    ({ subject, figures }) => runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }).levels,
  );

  it('says what every level is about, in every year and in a private year', () => {
    expect(new Set(played.map(({ id }) => id))).toEqual(new Set(Object.keys(EVERY_LEVEL)));
    expect(played.filter(({ about }) => about.trim() === '').map(({ name }) => name)).toEqual([]);
  });

  it('keeps the line short enough for one line on a phone, in the second person and with no figure', () => {
    const lines = [...new Set(played.filter(({ hud }) => !hud.sample).map(({ about }) => about))];
    expect(lines.filter((about) => about.length > 30)).toEqual([]);
    expect(lines.filter((about) => !/\byour?\b/.test(about))).toEqual([]);
    expect(lines.filter((about) => /\d/.test(about))).toEqual([]);
  });

  it('says the same about a level to its owner and to a visitor', () => {
    expect(played.map((level) => seenBy(level, true).about)).toEqual(played.map(({ about }) => about));
  });
});

describe('the sample places of a private year', () => {
  const YOU = /\byou(r|rs|’re|'re)?\b/i;
  const years = [ROUTE_CASES.private, ROUTE_CASES.privateAwarded];
  const sampleOf = ({ subject, figures }: StoryFixture) =>
    runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }).levels.filter(({ hud }) => hud.sample);
  const everyLine = (level: StoryLevel): string[] =>
    [level, seenBy(level, true)].flatMap(({ about, objective, copy }) => [
      about,
      objective,
      ...read(copy.arrival),
      ...read(copy.payoff),
      tally(level),
      copy.counter ? spoken(counterLine(copy.counter, 0)) : '',
    ]);

  it.each(years.map((year) => [year.subject.username, year] as const))(
    'speak about the sample and never to the reader, for %s',
    (_, year) => {
      const places = sampleOf(year);
      expect(places.length).toBeGreaterThan(9);
      expect(places.flatMap(everyLine).filter((line) => YOU.test(line))).toEqual([]);
    },
  );

  it('toast and announce nothing to the reader', () => {
    const { subject, figures } = ROUTE_CASES.private;
    const plan = runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR });
    const runKits = runKitsOf(plan.levels, plan.context);
    const said = plan.levels
      .filter(({ hud }) => hud.sample)
      .flatMap((story) => {
        const { build, route } = LEVEL_PLANS[story.id];
        return playLevel(build(story, plan.context), route(), 60, { runKits }).events.flatMap((event) =>
          event.kind === 'toast' || event.kind === 'announce' ? [event.text] : [],
        );
      });
    expect(said.length).toBeGreaterThan(20);
    expect(said.filter((line) => YOU.test(line))).toEqual([]);
  });

  it('lay the Boardwalk as the sample year’s, naming it once and then as it', () => {
    const [boardwalk] = sampleOf(ROUTE_CASES.private);
    expect([boardwalk?.about, ...read(boardwalk?.copy.arrival), ...read(boardwalk?.copy.payoff)]).toEqual([
      'the changes it merged',
      'This sample year shipped 12 changes',
      'Each one went through review and landed.',
      'One plank each, all the way across.',
      'This sample year shipped 12 changes',
      'Every one of them merged.',
      'Behind the runner, the way is lit.',
      'The longest plank, “Split the importer into steps”, took 41 days to lay.',
    ]);
  });

  it.each([
    ['beacons', 'payoff', 'Every project the sample year reached, burning as tall as the work left in it.'],
    ['first-light', 'payoff', '39% of the sample year’s work happened in these three hours.'],
    ['canal', 'arrival', 'That’s how long a typical merge request in the sample year stays open.'],
  ] as const)('say of the sample in %s’s %s: %s', (id, moment, line) => {
    const place = sampleOf(ROUTE_CASES.private).find((level) => level.id === id);
    expect(read(place?.copy[moment])).toContain(line);
  });

  it('name a sample village of forty teammates as the sample year’s, its counter too', () => {
    const forty = Array.from({ length: 40 }, (_, index) => ({ username: `teammate${index}`, exchanges: 40 - index }));
    const { copy } = inTheSampleVoice(
      levelOf({ ...guardian, uniqueCollaborators: 40, topCollaborators: forty }, 'stilt-village'),
    );
    expect([...read(copy.arrival), read(copy.payoff)[0], spoken(counterLine(copy.counter, 0))]).toEqual([
      'This sample year worked with 40 teammates',
      '820 exchanges, the 24 it worked with most each in a house.',
      '@teammate0 got 40 of them.',
      '820 exchanges, the sample year’s 24 closest lit',
      '0 of 684 exchanges with the sample year’s 24 closest lit, five per window',
    ]);
  });

  it('keep the reader’s own Day one and Your class speaking to them', () => {
    const levels = runPlan(ROUTE_CASES.private.figures, {
      reader: ROUTE_CASES.private.subject,
      gitlabYear: FIXTURE_YEAR,
    }).levels.filter(({ hud }) => !hud.sample);
    expect(levels.map(({ id }) => id)).toEqual(['boot', 'first-commit', 'your-class']);
    expect(levels.flatMap(everyLine).some((line) => YOU.test(line))).toBe(true);
  });
});
