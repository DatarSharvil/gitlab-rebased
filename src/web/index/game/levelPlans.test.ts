import { describe, expect, it } from 'vitest';
import { drawnRun } from '../../testing/drawnRun';
import { STORY_CONTEXT, storyOf } from '../../testing/storyOf';
import {
  ACHIEVEMENT_CASES,
  BEACON_CASES,
  COLLABORATION_CASES,
  COMPLEX_CASES,
  DUO_CASES,
  EDGE_CASES,
  FIXTURES,
  ROUTE_CASES,
} from '../figureFixtures';
import { runPlan } from '../runPlan';
import { createPlay, slotsFilled } from './engine';
import { LEVEL_PLANS, runKitsOf } from './levelPlans';
import { atMoment, playLevel } from './playLevel';

const YEARS = {
  ...Object.fromEntries(Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures])),
  ...EDGE_CASES,
  ...Object.fromEntries(Object.entries(DUO_CASES).map(([name, figures]) => [`Duo ${name}`, figures])),
  ...Object.fromEntries(Object.entries(BEACON_CASES).map(([name, figures]) => [`beacons ${name}`, figures])),
  ...Object.fromEntries(Object.entries(COMPLEX_CASES).map(([name, figures]) => [`complex ${name}`, figures])),
  ...Object.fromEntries(Object.entries(ACHIEVEMENT_CASES).map(([name, figures]) => [`achievements ${name}`, figures])),
  private: ROUTE_CASES.private.figures,
  'private awarded': ROUTE_CASES.privateAwarded.figures,
  ...Object.fromEntries(Object.entries(ROUTE_CASES).map(([name, { figures }]) => [`route ${name}`, figures])),
  ...Object.fromEntries(
    Object.entries(COLLABORATION_CASES).map(([name, { figures }]) => [`collaboration ${name}`, figures]),
  ),
};

const runs = Object.entries(YEARS).flatMap(([year, figures]) =>
  [undefined, ...runPlan(figures, STORY_CONTEXT).journeys].flatMap((journey) =>
    runPlan(figures, STORY_CONTEXT, journey).levels.map((story) => ({
      name: `${story.name} on the ${year} year${journey ? `, ${journey}` : ''}`,
      plan: LEVEL_PLANS[story.id],
      figures,
      story,
    })),
  ),
);

const DRAWN_ON = [
  FIXTURES.maximum.figures,
  DUO_CASES.heavy,
  ACHIEVEMENT_CASES.journey,
  COLLABORATION_CASES.designer.figures,
];

const drawn = Object.keys(LEVEL_PLANS).map((id) => {
  const run = runs.find(({ figures, story }) => story.id === id && DRAWN_ON.includes(figures));
  if (!run) throw new Error(`no year in DRAWN_ON shows ${id}`);
  return run;
});

describe('every level shown in a run', () => {
  it.each(runs)('$name lands its moment, gives up its collectible and beams out from the pad', ({ plan, story }) => {
    const level = plan.build(story, STORY_CONTEXT);
    const play = playLevel(level, plan.route(), 60);

    expect({
      done: play.level.done,
      collected: play.level.geometry.collectible?.got ?? true,
      beamedOut: play.beamedOut,
    }).toEqual({ done: true, collected: true, beamedOut: true });
  });

  it.each(drawn)('$name draws every moment to the beam out, its scene built once', ({ plan, story }) => {
    const { play, builds } = drawnRun(plan.build(story, STORY_CONTEXT), plan.route(), 60);

    expect({ beamedOut: play.beamedOut, builds }).toEqual({ beamedOut: true, builds: 1 });
  });

  it.each(runs)('$name opens its payoff with the moment landed and the runner shown', ({ plan, story }) => {
    const play = atMoment(plan.build(story, STORY_CONTEXT), 'payoff', plan.route(), { still: true });

    expect({ done: play.level.done, hidden: play.runner.hidden }).toEqual({ done: true, hidden: false });
  });

  it.each(runs)(
    '$name is laid out from the 480 pixel reference width, whatever the width of the screen',
    ({ plan, story }) => {
      const placed = (W: number) => {
        const { tips, ...geometry } = createPlay(plan.build(story, STORY_CONTEXT), { view: { W, H: 300 } }).level
          .geometry;
        return { ...geometry, tips: tips?.map(({ id, x, y }) => ({ id, x, y })) };
      };

      expect(placed(900)).toEqual(placed(480));
    },
  );
});

describe('Camp', () => {
  it('keeps its artifact within a double jump in a year of over 2,400 contributions', () => {
    const { figures } = ROUTE_CASES.prolific;
    const { build, route } = LEVEL_PLANS.camp;
    const play = playLevel(build(storyOf('camp', figures, STORY_CONTEXT, 'collaboration'), STORY_CONTEXT), route(), 60);

    expect(figures.contributions).toBeGreaterThan(2400);
    expect(play.level.geometry.collectible?.got).toBe(true);
  });
});

describe('the collectibles of a run', () => {
  it.each([
    ['a private year', ROUTE_CASES.private.figures, 2],
    ['a code year', FIXTURES.guardian.figures, 8],
  ])('give the HUD one artifact slot for each level of %s holding one', (_, figures, slots) => {
    const levels = runPlan(figures, STORY_CONTEXT).levels;
    const [first] = levels;
    if (!first) throw new Error('the run has no level');
    const play = createPlay(LEVEL_PLANS[first.id].build(first, STORY_CONTEXT), {
      runKits: runKitsOf(levels, STORY_CONTEXT),
    });
    expect(slotsFilled(play)).toHaveLength(slots);
  });
});
