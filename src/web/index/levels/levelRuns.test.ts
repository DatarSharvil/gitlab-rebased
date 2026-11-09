import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../figureFixtures';
import { LEVEL_PLANS } from '../game/levelPlans';
import { playLevel } from '../game/playLevel';
import { storyLevels } from '../storyLevels';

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

    expect({ done: level.done, collected: level.geometry.collectible?.got ?? true, beamedOut: play.beamedOut }).toEqual(
      {
        done: true,
        collected: true,
        beamedOut: true,
      },
    );
  });
});
