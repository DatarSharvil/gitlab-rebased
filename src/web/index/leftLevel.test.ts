import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../testing/memoryStorage';
import { COLLABORATION_CASES, FIXTURE_YEAR, ROUTE_CASES, type StoryFixture } from './figureFixtures';
import { leftLevel, levelKept, resumedAcross } from './leftLevel';
import { routePlans } from './runPlan';

describe('the level left', () => {
  it('is the route and level last kept', () => {
    const tab = memoryStorage();
    const left = leftLevel('alice', '2026', () => tab);
    left.set('code', 'boot');
    left.set('collaboration', 'big-climb');
    expect(left.get()).toEqual({ route: 'collaboration', id: 'big-climb' });
  });

  it('is kept per reader and year, however the handle is cased', () => {
    const tab = memoryStorage();
    leftLevel('Alice', '2026', () => tab).set('code', 'big-climb');
    expect(leftLevel('alice', '2026', () => tab).get()).toEqual({ route: 'code', id: 'big-climb' });
    expect(leftLevel('alice', '2025', () => tab).get()).toBeUndefined();
    expect(leftLevel('bob', '2026', () => tab).get()).toBeUndefined();
  });
});

describe('the place a run resumes at', () => {
  const routesOf = ({ subject, figures }: StoryFixture) => {
    const context = { reader: subject, gitlabYear: FIXTURE_YEAR };
    return routePlans(figures, context).map(({ route, levels }) => ({
      route,
      shown: levels.map(({ id }) => id),
    }));
  };

  it('is on the route the level was left on, The studio on the other route', () => {
    const { halfAndHalf } = ROUTE_CASES;
    const approving = { ...halfAndHalf.figures.contributionsBy, approved: 12 };
    const routes = routesOf({ ...halfAndHalf, figures: { ...halfAndHalf.figures, contributionsBy: approving } });
    expect(routes.map(({ route, shown }) => [route, shown.includes('studio')])).toEqual([
      ['code', false],
      ['collaboration', true],
    ]);
    const at = resumedAcross({ route: 'collaboration', id: 'studio' }, routes);
    expect(at).toEqual({ on: 1, at: routes[1]?.shown.indexOf('studio') });
  });

  it('is Camp on the other route where Camp was left there, not the first route’s Camp', () => {
    const routes = routesOf(ROUTE_CASES.halfAndHalf);
    expect(resumedAcross({ route: 'collaboration', id: 'camp' }, routes)).toEqual({
      on: 1,
      at: routes[1]?.shown.indexOf('camp'),
    });
    expect(resumedAcross({ route: 'code', id: 'camp' }, routes)).toEqual({
      on: 0,
      at: routes[0]?.shown.indexOf('camp'),
    });
  });

  it('is nowhere for a level its route does not show, or a route the year is not offered', () => {
    const routes = routesOf(COLLABORATION_CASES.designer).slice(0, 1);
    expect(resumedAcross({ route: 'code', id: 'studio' }, routes)).toBeUndefined();
    expect(resumedAcross({ route: 'collaboration', id: 'duo-bay' }, routes)).toBeUndefined();
    expect(resumedAcross(undefined, routes)).toBeUndefined();
  });

  it('is nowhere for a place kept before places named their route', () => {
    const tab = memoryStorage();
    tab.setItem('rebased:left:alice:2026', 'big-climb');
    expect(leftLevel('alice', '2026', () => tab).get()).toBeUndefined();
  });
});

describe('the level kept on entering one', () => {
  it('is the level an owner enters past Boot', () => {
    expect(levelKept('big-climb', 2, false)).toBe('big-climb');
  });

  it('is none on Boot, Continue there being Restart', () => {
    expect(levelKept('boot', 0, false)).toBeUndefined();
  });

  it('is none for a visitor, whose start screen never offers Continue', () => {
    expect(levelKept('big-climb', 2, true)).toBeUndefined();
  });
});
