import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES, ROUTE_CASES, type StoryFixture } from '../../figureFixtures';
import { type Journey, runPlan } from '../../runPlan';
import { endActionsOf } from './endActions';

const planOf = ({ subject, figures }: StoryFixture, journey?: Journey) =>
  runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }, journey);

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

  it.each([
    ['an owner', false],
    ['a visitor', true],
  ])('lead %s from a sample year’s card back to the year, with no share and no saved image', (_, visitor) => {
    expect(endActionsOf(planOf(ROUTE_CASES.private, 'sample-code'), visitor)).toEqual(['ownYear', 'menu']);
    expect(endActionsOf(planOf(ROUTE_CASES.private, 'sample-collaboration'), visitor)).toEqual(['ownYear', 'menu']);
  });
});
