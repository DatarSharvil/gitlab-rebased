import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_CASES, FIXTURE_YEAR, FIXTURES } from './figureFixtures';
import { achievementsCopy } from './levelCopy';
import { type LevelCopyText, shownCopy, spoken } from './phrases';
import { storyLevels } from './storyLevels';

const read = (text: LevelCopyText | undefined) => {
  const { headline, body } = shownCopy(text ?? { headline: [], body: [] });
  return [spoken(headline), ...body.map(spoken)];
};

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const levelOf = (figures: (typeof ACHIEVEMENT_CASES)[keyof typeof ACHIEVEMENT_CASES]) =>
  storyLevels(figures, CONTEXT).find(({ id }) => id === 'achievements');

describe('the achievements level', () => {
  it('sits after The canal and before Your class, in a year with a public award', () => {
    const ids = storyLevels(ACHIEVEMENT_CASES.journey, CONTEXT).map(({ id }) => id);

    expect(ids.slice(-3)).toEqual(['canal', 'achievements', 'your-class']);
  });

  it.each([
    ['no awards', FIXTURES.guardian.figures],
    ['only private awards', ACHIEVEMENT_CASES.privateOnly],
  ])('is left out of a year with %s', (_, figures) => {
    expect(levelOf(figures)).toBeUndefined();
  });

  it('names the place, carries no code and hands the level its reactors and contributor level', () => {
    const level = levelOf(ACHIEVEMENT_CASES.journey);

    expect({
      name: level?.name,
      code: level?.code,
      place: level?.place,
      reactors: level?.objects?.frames?.length,
    }).toEqual({
      name: 'The workshop',
      code: undefined,
      place: { workshop: { tier: 3 } },
      reactors: 7,
    });
  });
});

describe('the achievements level’s copy', () => {
  it('leads with the contributor level on gitlab.com, and names the rarest, the private count and the rings', () => {
    const copy = achievementsCopy(ACHIEVEMENT_CASES.journey);

    expect(read(copy.arrival)).toEqual([
      'Level 3 contributor',
      '63 awards across 7 achievements.',
      'The rarer the award, the brighter the glow.',
    ]);
    expect(read(copy.payoff)).toEqual([
      'Level 3 contributor',
      '63 awards across 7 achievements.',
      'Rarest: Notable Contributor, legendary.',
      '2 more from groups that aren’t public.',
      'Three of five rings lit.',
    ]);
    expect(copy.counter).toEqual({ total: 7, unit: 'achievements awarded' });
  });

  it('leads with the number of achievements off gitlab.com, with no rings and no rarity', () => {
    const copy = achievementsCopy(ACHIEVEMENT_CASES.selfManaged);

    expect(read(copy.arrival)).toEqual(['8 achievements awarded', '64 awards across 8 achievements.']);
    expect(read(copy.payoff)).toEqual(['8 achievements awarded', '64 awards across 8 achievements.']);
  });

  it('speaks only of the rings where the contributor level is the year’s one award', () => {
    const copy = achievementsCopy(ACHIEVEMENT_CASES.levelOnly);

    expect(read(copy.arrival)).toEqual(['Level 2 contributor']);
    expect(read(copy.payoff)).toEqual(['Level 2 contributor', 'Two of five rings lit.']);
    expect(copy.counter).toBeUndefined();
  });

  it('speaks of one achievement in the singular', () => {
    const copy = achievementsCopy(ACHIEVEMENT_CASES.single);

    expect(read(copy.payoff)).toEqual(['1 achievement awarded', '1 achievement awarded this year.']);
    expect(copy.counter).toEqual({ total: 1, unit: 'achievement awarded' });
  });

  it('says every ring is lit at the top contributor level', () => {
    expect(read(achievementsCopy(ACHIEVEMENT_CASES.topTier).payoff)).toContain('All five rings lit.');
  });

  it('counts only the reactors in the room past the cap, and sends the reader to the dashboard for the rest', () => {
    const copy = achievementsCopy(ACHIEVEMENT_CASES.many);

    expect(read(copy.arrival)).toEqual([
      '30 achievements awarded',
      '115 awards across 30 achievements.',
      'The top 20 are here, the other 10 on your dashboard.',
    ]);
    expect(copy.counter).toEqual({ total: 20, unit: 'achievements awarded' });
  });

  it('keeps every achievement in the room where the cap is lifted', () => {
    const copy = achievementsCopy(ACHIEVEMENT_CASES.many, Number.POSITIVE_INFINITY);

    expect(read(copy.arrival)).not.toContain('The top 20 are here, the other 10 on your dashboard.');
    expect(copy.counter?.total).toBe(30);
  });
});
