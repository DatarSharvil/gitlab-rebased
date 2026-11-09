import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../figureFixtures';
import { storyLevels } from '../storyLevels';
import { LEVEL_PLANS, runLevels } from './levelPlans';
import { playLevel } from './playLevel';

const stories = () =>
  storyLevels(FIXTURES.guardian.figures, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR });

describe('LEVEL_PLANS', () => {
  it('registers every landed level in kit order', () => {
    expect(LEVEL_PLANS.map(({ id }) => id)).toEqual([
      'boot',
      'first-commit',
      'boardwalk',
      'glow-water',
      'duo-bay',
      'first-light',
      'camp',
      'beacons',
      'big-climb',
      'stilt-village',
      'complex',
      'canal',
      'your-class',
    ]);
  });
});

describe('runLevels', () => {
  it('plays the built levels in run order, opening on Boot', () => {
    const run = runLevels(stories());
    expect(run[0]?.story.id).toBe('boot');
    const order = stories().map(({ id }) => id);
    const ids = run.map(({ story }) => story.id);
    expect(ids).toEqual(order.filter((id) => ids.includes(id)));
  });

  it('plays only the levels built so far', () => {
    expect(runLevels(stories()).length).toBe(
      stories().filter(({ id }) => LEVEL_PLANS.some((plan) => plan.id === id)).length,
    );
  });

  it('numbers the HUD across the levels it plays, so the count is honest', () => {
    const run = runLevels(stories());
    expect(run.map(({ story }) => story.hud)).toEqual(
      run.map((_, index) => ({ number: index + 1, total: run.length })),
    );
  });
});

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const YEARS = {
  ...Object.fromEntries(Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures])),
  ...EDGE_CASES,
};

const runs = LEVEL_PLANS.flatMap((plan) =>
  Object.entries(YEARS).flatMap(([year, figures]) => {
    const story = storyLevels(figures, CONTEXT).find((level) => level.id === plan.id);
    return story ? [{ name: `${story.name} on the ${year} year`, plan, story }] : [];
  }),
);

describe('every level shown in a run', () => {
  it.each(runs)('$name lands its moment, gives up its collectible and beams out from the pad', ({ plan, story }) => {
    const level = plan.build(story, CONTEXT);
    const play = playLevel(level, plan.route(), 60);

    expect({
      done: level.done,
      collected: level.geometry.collectible?.got ?? true,
      beamedOut: play.beamedOut,
    }).toEqual({ done: true, collected: true, beamedOut: true });
  });
});
