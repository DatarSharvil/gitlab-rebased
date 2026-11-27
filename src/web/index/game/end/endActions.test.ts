import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES, ROUTE_CASES, type StoryFixture } from '../../figureFixtures';
import { runPlan } from '../../runPlan';
import { endActionsOf } from './endActions';

const planOf = ({ subject, figures }: StoryFixture) => runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR });

describe('the actions under the card', () => {
  it('lead with sharing the reader’s own card, then saving it and every archetype', () => {
    expect(endActionsOf(planOf(FIXTURES.guardian), false)).toEqual(['shareYours', 'save', 'archetypes', 'menu']);
  });

  it('lead a visitor to play their own, the card still theirs to share', () => {
    expect(endActionsOf(planOf(FIXTURES.guardian), true)).toEqual([
      'playYourOwn',
      'shareThis',
      'save',
      'archetypes',
      'menu',
    ]);
  });

  it('leave every archetype out of a private year, its card reading no signal', () => {
    expect(endActionsOf(planOf(ROUTE_CASES.private), false)).toEqual(['shareYours', 'save', 'menu']);
  });
});
