import { describe, expect, it } from 'vitest';
import { deepLinkAcross } from './deepLink';
import {
  COLLABORATION_CASES,
  FIXTURE_INSTANCE,
  FIXTURE_YEAR,
  FIXTURES,
  linesWithheld,
  ROUTE_CASES,
  type StoryFixture,
} from './figureFixtures';
import { type LevelCopyText, shownCopy, spoken } from './phrases';
import { type Journey, routePlans, runPlan } from './runPlan';
import type { StoryLevel } from './storyLevels';

const planOf = ({ subject, figures }: StoryFixture, journey?: Journey) =>
  runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }, journey);

const read = (copy: LevelCopyText | undefined): string[] => {
  if (!copy) return [];
  const { headline, body } = shownCopy(copy);
  return [spoken(headline), ...body.map(spoken)].filter(Boolean);
};

const tally = (level: StoryLevel): string =>
  (level.copy.tally ?? []).map((clause) => spoken(shownCopy({ headline: clause, body: [] }).headline)).join(' · ');

describe('the route a year takes', () => {
  it.each([
    ['a designer with two typo-fix merges', ROUTE_CASES.designer],
    ['a product manager with no merge', ROUTE_CASES.productManager],
    ['a maintainer with 10 merges and 500 comments', ROUTE_CASES.reviewer],
    ['an engineer half code and half comments', ROUTE_CASES.halfAndHalf],
    ['a community contributor with 3 merges', ROUTE_CASES.community],
    ['a newcomer with 1 merge, 40 comments and an issue', ROUTE_CASES.newcomer],
    ['a year with one public comment', ROUTE_CASES.oneComment],
    ['a designer with no merge', COLLABORATION_CASES.designer],
  ])('plays main’s journey, the code route, for %s', (_, year) => {
    expect(planOf(year).route).toBe('code');
  });

  it.each([
    ['a year with nothing public', ROUTE_CASES.private],
    ['a year with nothing public but an award', ROUTE_CASES.privateAwarded],
  ])('plays the private year for %s', (_, year) => {
    expect(planOf(year).route).toBe('private');
  });

  it.each([
    ['a designer with two typo-fix merges', ROUTE_CASES.designer],
    ['a product manager with no merge', ROUTE_CASES.productManager],
    ['a maintainer with 10 merges and 500 comments', ROUTE_CASES.reviewer],
    ['an engineer half code and half comments', ROUTE_CASES.halfAndHalf],
    ['a community contributor with 3 merges', ROUTE_CASES.community],
    ['a newcomer with 1 merge, 40 comments and an issue', ROUTE_CASES.newcomer],
    ['a year with one public comment', ROUTE_CASES.oneComment],
  ])('offers %s the collaboration route, having a collaboration', (_, year) => {
    expect(planOf(year).journeys).toEqual(['collaboration']);
  });

  it.each([
    ['a code year with no collaboration', FIXTURES.guardian],
    ['a year with nothing public', ROUTE_CASES.private],
  ])('offers %s no collaboration route', (_, year) => {
    expect(planOf(year).journeys).not.toContain('collaboration');
  });

  it('plays the collaboration route where it is asked for, offering the code route back', () => {
    const year = ROUTE_CASES.productManager;
    expect(planOf(year, 'collaboration')).toMatchObject({ route: 'collaboration', journeys: ['code'] });
    expect(planOf(year, 'code')).toEqual(planOf(year));
  });

  it.each([
    ['a code year with no collaboration', FIXTURES.guardian, 'collaboration'],
    ['a year with nothing public', ROUTE_CASES.private, 'collaboration'],
    ['a year with public work', ROUTE_CASES.designer, 'sample-code'],
  ] as const)('plays %s its own default where asked for a journey it is not offered', (_, year, journey) => {
    expect(planOf(year, journey)).toEqual(planOf(year));
  });
});

describe('what each place of main’s journey counts', () => {
  const placesOf = (year: StoryFixture) => planOf(year).levels.map(({ name, about }) => `${name}: ${about}`);

  it('reads merges in a code year', () => {
    expect(placesOf(FIXTURES.guardian)).toEqual([
      'Boot: your year on GitLab, in levels',
      'First commit: the first change you merged',
      'Boardwalk: the changes you merged',
      'Glow water: the days you were active',
      'First light: the hours you were busiest',
      'Duo bay: Duo reading your work first',
      'Stilt village: who you worked with most',
      'Camp: where you merged the most',
      'Beacons: other projects you merged into',
      'The big climb: your busiest month',
      'The complex: your projects and people',
      'The canal: how fast your changes merged',
      'The workshop: the awards you earned',
      'Your class: your type of contributor',
    ]);
  });

  it.each([
    ['a product manager with no merge', ROUTE_CASES.productManager],
    ['a designer with no merge', COLLABORATION_CASES.designer],
  ])('falls back to the work %s has: first contribution, comments, projects and months', (_, year) => {
    expect(placesOf(year)).toEqual(
      expect.arrayContaining([
        'First contribution: your first contribution',
        'Boardwalk: the comments you left',
        'Camp: where you worked the most',
        'The big climb: your busiest month',
        'The complex: your projects and people',
        'The canal: the months you were active',
      ]),
    );
  });

  it('lays the Boardwalk of a year with one public comment with that comment', () => {
    const boardwalk = planOf(ROUTE_CASES.oneComment).levels.find(({ id }) => id === 'boardwalk');
    expect(read(boardwalk?.copy.arrival)).toEqual([
      'You left 1 comment',
      'It moved a conversation forward.',
      'One plank, and the way across.',
    ]);
  });

  it('names the projects of a year with no merge by its public contributions', () => {
    const { levels } = planOf(COLLABORATION_CASES.designer);
    expect(levels.find(({ id }) => id === 'camp')?.sign).toBe('lantern-ui');
    expect(levels.find(({ id }) => id === 'beacons')?.objects?.beacons?.[0]?.name).toBe('harbor-docs');
  });
});

describe('a place the year has nothing for', () => {
  const EVERY_PLACE = [
    'boot',
    'first-commit',
    'boardwalk',
    'glow-water',
    'first-light',
    'duo-bay',
    'stilt-village',
    'camp',
    'beacons',
    'big-climb',
    'complex',
    'canal',
    'achievements',
    'your-class',
  ];

  it.each([
    ['a code year', FIXTURES.guardian],
    ['a product manager with no merge', ROUTE_CASES.productManager],
    ['a designer with no merge', COLLABORATION_CASES.designer],
    ['a year with one public comment', ROUTE_CASES.oneComment],
    ['a year of over 2,400 contributions', ROUTE_CASES.prolific],
  ])('is still played: %s plays every place, the HUD and Boot counting fourteen', (_, year) => {
    const { levels } = planOf(year);
    expect(levels.map(({ id }) => id)).toEqual(EVERY_PLACE);
    expect(new Set(levels.map(({ hud }) => hud.total))).toEqual(new Set([14]));
    expect(read(levels[0]?.copy.arrival)[1]).toMatch(/, in fourteen levels\.$/);
  });

  const said = (level: StoryLevel) => [
    level.code ?? '',
    ...read(level.copy.arrival),
    ...read(level.copy.payoff),
    tally(level),
  ];

  it.each([
    ['a code year', FIXTURES.guardian, ['duo-bay', 'achievements']],
    [
      'a product manager with no merge',
      ROUTE_CASES.productManager,
      ['duo-bay', 'stilt-village', 'beacons', 'achievements'],
    ],
    ['a year with one public comment', ROUTE_CASES.oneComment, ['duo-bay', 'stilt-village', 'beacons', 'achievements']],
  ] as const)('cites no figure and no zero in %s, and never calls the year empty', (_, year, ids) => {
    const places = planOf(year).levels.filter(({ id }) => (ids as readonly string[]).includes(id));
    expect(places.map(({ id }) => id)).toEqual(ids);
    expect(places.filter(({ copy }) => copy.counter)).toEqual([]);
    expect(places.flatMap(said).filter((line) => /\d|\bno\b|empty|nothing/i.test(line))).toEqual([]);
    expect(places.filter(({ copy }) => read(copy.arrival).length === 0)).toEqual([]);
  });
});

describe('the archetype a year reads as', () => {
  it.each([
    ['a year with one public comment', ROUTE_CASES.oneComment],
    ['a year with nothing public', ROUTE_CASES.private],
    ['a year with nothing public but an award', ROUTE_CASES.privateAwarded],
  ])('reads %s, which leans nowhere, as the Artisan', (_, year) => {
    expect(planOf(year).archetype.title).toBe('The Artisan');
  });

  it.each([
    ['a designer with two typo-fix merges', 'The Artisan', ROUTE_CASES.designer],
    ['a designer with no merge', 'The Artisan', COLLABORATION_CASES.designer],
    ['an approver with no merge and no design', 'The Guardian', COLLABORATION_CASES.approver],
    ['a maintainer with 10 merges, 160 approvals and 500 comments', 'The Guardian', ROUTE_CASES.reviewer],
  ])('reads %s, with over 40 collaborations a merge, on collaboration signals, as %s', (_, title, year) => {
    expect(planOf(year).archetype).toMatchObject({ title, readOn: 'collaboration' });
  });

  it.each([
    ['an engineer half code and half comments', ROUTE_CASES.halfAndHalf],
    ['a community contributor with 3 merges', ROUTE_CASES.community],
  ])('reads %s, with no more than 40 collaborations a merge, on code signals', (_, year) => {
    expect(planOf(year).archetype.readOn).toBe('code');
  });

  it.each([
    ['a maintainer with 10 merges, 160 approvals and 500 comments', ROUTE_CASES.reviewer],
    ['an engineer half code and half comments', ROUTE_CASES.halfAndHalf],
  ])('keeps the archetype of %s on the collaboration route, in Your class and on the card', (_, year) => {
    const { archetype } = planOf(year);
    const other = planOf(year, 'collaboration');

    expect(other.archetype).toEqual(archetype);
    expect(other.levels.find(({ id }) => id === 'your-class')).toMatchObject({ archetype });
    expect(other.card.archetype).toBe(archetype.key);
  });

  it('reads a code year that leans below typical on every signal as the Artisan, not its least negative lean', () => {
    const slowAndLarge = {
      ...FIXTURES.guardian,
      figures: {
        ...FIXTURES.guardian.figures,
        totalAuthoredMRs: 100,
        totalReviewedMRs: 0,
        totalMergedMRs: 10,
        totalLinesAdded: 30000,
        totalLinesDeleted: 30000,
        shrinkingMRs: 0,
        uniqueCollaborators: 0,
        activeDays: 300,
      },
    };
    expect(planOf(slowAndLarge)).toMatchObject({ route: 'code', archetype: { title: 'The Artisan' } });
  });

  it.each([
    ['The Guardian', FIXTURES.guardian],
    ['The Mentor', FIXTURES.mentor],
    ['The Engine', FIXTURES.engine],
  ])('reads %s from a run that withheld the line counts, from the signals that need none', (title, year) => {
    expect(planOf(linesWithheld(year)).archetype.title).toBe(title);
  });

  it('draws the archetype of a run that withheld the line counts on its card', () => {
    expect(planOf(linesWithheld(FIXTURES.guardian)).card).toMatchObject({ archetype: 'guardian', role: 'Guardian' });
  });

  it.each(Object.entries(ROUTE_CASES))('gives Your class and the card of %s the archetype of the plan', (_, year) => {
    const { archetype, levels, card } = planOf(year);
    expect(levels.find(({ id }) => id === 'your-class')).toMatchObject({ archetype });
    expect(card.archetype).toBe(archetype.key);
  });
});

describe('the card a route draws', () => {
  it('puts comments, approvals and people on the card of a collaboration route by default', () => {
    expect(planOf(COLLABORATION_CASES.designer, 'collaboration').picks).toEqual(['comments', 'approvals', 'people']);
  });

  it('puts merge requests, reviews and people on the card of a code route by default', () => {
    expect(planOf(FIXTURES.guardian).picks).toEqual(['mrs', 'reviews', 'people']);
  });

  it.each([
    [
      'a product manager, who worked with no one on a merge request',
      planOf(ROUTE_CASES.productManager),
      ['comments', 'approvals', 'contrib'],
    ],
    ['a code year with no review and no one worked with', planOf(ROUTE_CASES.halfAndHalf), ['mrs', 'contrib', 'days']],
  ])('fills the card of %s from the next numbers that are not zero', (_, plan, picks) => {
    expect(plan.picks).toEqual(picks);
  });

  it.each([
    ['a product manager with no merge', ROUTE_CASES.productManager, ['comments', 'approvals', 'contrib']],
    ['a year of 700 comments and no merge', ROUTE_CASES.commenter, ['comments', 'approvals', 'people']],
  ] as const)(
    'draws the card of %s, read on collaboration signals, by them on main’s journey too',
    (_, year, picks) => {
      const plan = planOf(year);
      expect(plan).toMatchObject({ route: 'code', archetype: { readOn: 'collaboration' } });
      expect(plan.picks).toEqual(picks);
      expect(plan.card.monthly).toEqual({ of: 'contributions', counts: year.figures.monthlyContributions });
      expect(plan.card.stats.projects).toBe(year.figures.projectContributions.length);
    },
  );

  it('tags a year of 700 comments, many approvals and no merge for its approvals, calling it no quiet hand', () => {
    const { subject, figures } = ROUTE_CASES.commenter;
    const unbroken = { ...figures, longestStreak: null };
    expect(runPlan(unbroken, { reader: subject, gitlabYear: FIXTURE_YEAR }).card.tag).toBe('Trusted approver');
  });

  it.each([
    ['read on collaboration signals', ROUTE_CASES.productManager],
    ['read on code signals', ROUTE_CASES.halfAndHalf],
  ])('draws the same card for a year %s on either route', (_, year) => {
    expect(planOf(year, 'collaboration').card).toEqual(planOf(year).card);
    expect(planOf(year, 'collaboration').picks).toEqual(planOf(year).picks);
  });

  it('keeps main’s card for a year read on code signals', () => {
    expect(planOf(ROUTE_CASES.halfAndHalf).card).toMatchObject({
      readOn: 'code',
      monthly: { of: 'merges', counts: ROUTE_CASES.halfAndHalf.figures.monthlyMerges },
    });
  });

  it.each([
    ['a collaboration year', COLLABORATION_CASES.designer, { comments: 500, approvals: 80, issues: 25 }],
    ['a code year', ROUTE_CASES.halfAndHalf, { comments: 100, approvals: 0, issues: 0 }],
  ])('counts the comments, approvals and issues opened of %s for the card', (_, year, counts) => {
    expect(planOf(year).card.stats).toMatchObject(counts);
  });

  it('charts a collaboration route’s card by its contributions each month', () => {
    const { card } = planOf(COLLABORATION_CASES.designer, 'collaboration');
    expect(card.readOn).toBe('collaboration');
    expect(card.monthly?.of).toBe('contributions');
    expect(card.monthly?.counts.reduce((sum, count) => sum + count, 0)).toBe(654);
  });
});

describe('the two routes of the same year', () => {
  it('plays a designer’s year by default on the code route’s places', () => {
    const plan = planOf(ROUTE_CASES.designer);

    expect(plan.levels.map(({ name }) => name)).toContain('First commit');
    expect(plan.levels.map(({ id }) => id)).not.toContain('studio');
    expect(plan.picks).toEqual(['comments', 'approvals', 'contrib']);
  });

  it('plays the collaboration route on its own places', () => {
    const plan = planOf(ROUTE_CASES.designer, 'collaboration');

    expect(plan.levels.map(({ id }) => id)).toContain('studio');
  });
});

describe('a private year', () => {
  const levelOf = (year: StoryFixture, id: string) => {
    const found = planOf(year).levels.find((level) => level.id === id);
    if (!found) throw new Error(`${id} is not in the run`);
    return found;
  };

  it.each([
    ['with an award', ROUTE_CASES.privateAwarded],
    ['without one', ROUTE_CASES.private],
  ])('plays Boot, Day one and Your class, %s, numbered out of three', (_, year) => {
    expect(planOf(year).levels.map(({ name, hud }) => `${name} ${hud.number} / ${hud.total}`)).toEqual([
      'Boot 1 / 3',
      'Day one 2 / 3',
      'Your class 3 / 3',
    ]);
  });

  it('boots a private year onto its class, calling it no builder', () => {
    expect(read(levelOf(ROUTE_CASES.private, 'boot').copy.arrival)).toEqual([
      'Rebased 2026',
      '@noor.haddad, this is your year on GitLab, in three levels.',
      'Reach the end to see your class.',
    ]);
  });

  it('carves the join year on Day one’s stone and says which year on GitLab this is', () => {
    const dayOne = levelOf(ROUTE_CASES.private, 'first-commit');
    expect(dayOne.stone).toBe('2024');
    expect(read(dayOne.copy.arrival)).toEqual(['You joined GitLab on Nov 4, 2024', '2026 is your third year here.']);
    expect(tally(dayOne)).toBe('joined · Nov 4, 2024 · year three');
  });

  it('names the year’s award on Day one where there is one', () => {
    expect(read(levelOf(ROUTE_CASES.privateAwarded, 'first-commit').copy.arrival)).toEqual([
      'You joined GitLab on Jan 15, 2018',
      '2026 is your ninth year here.',
      'This year you were awarded Docs hero.',
    ]);
  });

  it('reads the class in Your class without citing lines or changes the year has none of', () => {
    const yourClass = levelOf(ROUTE_CASES.private, 'your-class');
    expect(read(yourClass.copy.payoff)).toEqual([
      'You’re the Artisan',
      'An Artisan does careful work, much of it out of sight.',
      'The way out is ahead.',
    ]);
    expect(tally(yourClass)).toBe('your card · ready');
  });

  it.each([
    ['with an award', ROUTE_CASES.privateAwarded],
    ['without one', ROUTE_CASES.private],
  ])('shows tallies, never a counter counting up from zero, on every level %s', (_, year) => {
    expect(planOf(year).levels.filter(({ copy }) => copy.counter)).toEqual([]);
  });

  it.each([
    ['with an award', ROUTE_CASES.privateAwarded],
    ['without one', ROUTE_CASES.private],
  ])('says no zero and never calls the year empty, in any level %s', (_, year) => {
    const said = planOf(year).levels.flatMap((level) => [
      ...read(level.copy.arrival),
      ...read(level.copy.payoff),
      tally(level),
    ]);
    expect(said.filter((line) => /\b0\b|\bno\b|empty|nothing/i.test(line))).toEqual([]);
  });

  it('puts three facts on the card, the award last, and tags it with the year on GitLab', () => {
    expect(planOf(ROUTE_CASES.privateAwarded).card).toMatchObject({
      tag: 'Year nine on GitLab',
      since: 'since Jan 2018',
      facts: [
        { label: 'joined', value: 'Jan 2018' },
        { label: 'on gitlab', value: 'Year nine' },
        { label: 'awarded', value: 'Docs hero' },
      ],
    });
  });

  it('fills the award’s place with the year’s private work where there is no award', () => {
    expect(planOf(ROUTE_CASES.private).card.facts?.[2]).toMatchObject({ label: 'this year’s work', value: 'Private' });
  });

  it('leaves the card no numbers to pick', () => {
    expect(planOf(ROUTE_CASES.private).picks).toEqual([]);
  });

  it.each([
    ['a code year', FIXTURES.guardian],
    ['a collaboration year', ROUTE_CASES.productManager],
  ])('puts no facts on the card of %s', (_, year) => {
    expect(planOf(year).card.facts).toBeUndefined();
  });
});

describe('the sample years a private year is offered', () => {
  const sampleOf = (journey: Journey, year: StoryFixture = ROUTE_CASES.private) => planOf(year, journey);

  it('offers a private year a sample code year and a sample collaboration year', () => {
    expect(planOf(ROUTE_CASES.private).journeys).toEqual(['sample-code', 'sample-collaboration']);
  });

  it.each([
    ['a year with public work', ROUTE_CASES.designer],
    ['a code year with no collaboration', FIXTURES.guardian],
  ])('offers %s no sample year', (_, year) => {
    expect(planOf(year).journeys).not.toContain('sample-code');
    expect(planOf(year).journeys).not.toContain('sample-collaboration');
  });

  it('plays the sample code year on the code route, offering the reader’s own year back and the other sample', () => {
    expect(sampleOf('sample-code')).toMatchObject({
      journey: 'sample-code',
      route: 'code',
      sample: 'code',
      journeys: ['private', 'sample-collaboration'],
    });
  });

  it('plays the sample collaboration year on the collaboration route, a designer’s year with The studio', () => {
    const plan = sampleOf('sample-collaboration');
    expect(plan).toMatchObject({
      route: 'collaboration',
      sample: 'collaboration',
      archetype: { title: 'The Artisan' },
    });
    expect(plan.levels.map(({ id }) => id)).toContain('studio');
    expect(plan.journeys).toEqual(['private', 'sample-code']);
  });

  it('plays the reader’s own year again on coming back from a sample', () => {
    expect(sampleOf('private')).toEqual(planOf(ROUTE_CASES.private));
  });

  it('plays a handful of merges and reviews in the sample code year, and no merge in the collaboration one', () => {
    const code = sampleOf('sample-code').figures;
    const collaboration = sampleOf('sample-collaboration').figures;
    expect([code.totalMergedMRs, code.totalReviewedMRs]).toEqual([12, 24]);
    expect([collaboration.totalMergedMRs, collaboration.contributionsBy.design]).toEqual([0, 21]);
  });

  it.each(['sample-code', 'sample-collaboration'] as const)(
    'plays the same %s for every private year, none of the reader’s own figures in it',
    (journey) => {
      const one = sampleOf(journey, ROUTE_CASES.private);
      const other = sampleOf(journey, ROUTE_CASES.privateAwarded);
      expect(one.levels).toEqual(other.levels);
      expect(one.card).toEqual(other.card);
      expect(one.context.reader.username).not.toBe(ROUTE_CASES.private.subject.username);
    },
  );

  it.each([
    ['sample-code', 'Sample code year'],
    ['sample-collaboration', 'Sample collaboration year'],
  ] as const)('marks every level of the %s as the sample in the HUD', (journey, name) => {
    expect(new Set(sampleOf(journey).levels.map(({ hud }) => hud.sample))).toEqual(new Set([name]));
  });

  it('marks no level of the reader’s own year as a sample', () => {
    expect(planOf(FIXTURES.guardian).levels.filter(({ hud }) => hud.sample)).toEqual([]);
  });

  it('boots a sample year as an invented one, whose card is not the reader’s', () => {
    const plan = sampleOf('sample-code');
    const boot = plan.levels.find(({ id }) => id === 'boot');
    expect(read(boot?.copy.arrival)).toEqual([
      'A sample code year',
      'An invented year, to show what a code year plays like, in fourteen levels.',
      'Reach the end to see its card. Your own card stays yours.',
    ]);
  });

  it.each([
    ['sample-code', 'Sample code year'],
    ['sample-collaboration', 'Sample collaboration year'],
  ] as const)('ends the %s on a card named for the sample, its numbers to pick', (journey, handle) => {
    const { card, picks } = sampleOf(journey);
    expect(card).toMatchObject({ handle, tag: 'Sample year' });
    expect(card.facts).toBeUndefined();
    expect(picks).toHaveLength(3);
  });

  it.each(['sample-code', 'sample-collaboration'] as const)(
    'links nothing in the %s, its projects and people being invented',
    (journey) => {
      const plan = runPlan(
        ROUTE_CASES.private.figures,
        { reader: ROUTE_CASES.private.subject, gitlabYear: FIXTURE_YEAR, instanceUrl: FIXTURE_INSTANCE },
        journey,
      );
      expect(JSON.stringify(plan.levels)).not.toContain(FIXTURE_INSTANCE);
    },
  );

  it('plays the reader’s own figures and context on their own year', () => {
    const { figures, subject } = ROUTE_CASES.designer;
    const context = { reader: subject, gitlabYear: FIXTURE_YEAR };
    const plan = runPlan(figures, context);
    expect(plan).toMatchObject({ sample: null, figures, context });
  });
});

describe('the routes a year can be linked to or resumed on', () => {
  const routesOf = ({ subject, figures }: StoryFixture) =>
    routePlans(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }).map(({ journey }) => journey);

  it.each([
    ['a year offered the collaboration route', ROUTE_CASES.halfAndHalf, ['code', 'collaboration']],
    ['a code year with no collaboration', FIXTURES.guardian, ['code']],
    ['a private year, its samples left out', ROUTE_CASES.private, ['private']],
  ] as const)('are the default and the other route of %s', (_, year, journeys) => {
    expect(routesOf(year)).toEqual(journeys);
  });

  it.each([
    ['onto the collaboration route of a year offered it', ROUTE_CASES.designer, 1],
    ['nowhere for a year not offered it', FIXTURES.guardian, undefined],
    ['nowhere for a private year, its samples having no place to link to', ROUTE_CASES.private, undefined],
  ] as const)('link The studio %s', (_, { subject, figures }, on) => {
    const routes = routePlans(figures, { reader: subject, gitlabYear: FIXTURE_YEAR });
    const shown = routes.map(({ levels }) => levels.map(({ id }) => id));
    expect(deepLinkAcross('#studio', shown)?.on).toBe(on);
  });
});
