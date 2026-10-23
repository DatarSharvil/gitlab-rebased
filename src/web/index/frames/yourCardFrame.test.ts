import { describe, expect, it } from 'vitest';
import { FIXTURES, withheld } from './figureFixtures';
import { shownCopy } from './frameCopy';
import { CARD_STATS, cardFace, cardStats, YOUR_CARD_EYEBROW, yourCardCopy } from './yourCardFrame';

const sourcesOf = (fixture: (typeof FIXTURES)[keyof typeof FIXTURES]) => ({
  ...fixture.figures,
  capabilities: fixture.capabilities,
});

describe('the your card copy', () => {
  it('names the card as the shape of the reader’s year and asks them to share it', () => {
    expect(YOUR_CARD_EYEBROW).toBe('YOUR IMPRINT');
    expect(shownCopy(yourCardCopy())).toEqual({
      headline: 'This is the shape of your year.',
      body: [['Share some of your light with the people who helped make it.']],
      caption: [],
    });
  });
});

describe('the card face', () => {
  it('shows the handle, the archetype with its tagline, and since when the reader has been on GitLab', () => {
    const face = cardFace(sourcesOf(FIXTURES.pioneer), FIXTURES.pioneer.subject.username);
    expect(face).toMatchObject({
      handle: `@${FIXTURES.pioneer.subject.username}`,
      role: 'The Pioneer',
      tagline: 'Long-haul finisher',
    });
    expect(cardFace(sourcesOf(FIXTURES.guardian), 'g').since).toBe('since Apr 2019');
  });

  it('gives every archetype its own tagline', () => {
    const taglines = [
      FIXTURES.guardian,
      FIXTURES.mentor,
      FIXTURES.engine,
      FIXTURES.pioneer,
      FIXTURES.refactorer,
      FIXTURES.artisan,
    ].map((fixture) => cardFace(sourcesOf(fixture), 'x').tagline);
    expect(taglines).toEqual([
      'Pipeline whisperer',
      'Review lighthouse',
      'Merge machine',
      'Long-haul finisher',
      'Diff trimmer',
      'Detail hunter',
    ]);
  });

  it('leaves the archetype off when diff statistics are withheld, rather than guessing one', () => {
    const face = cardFace({ ...sourcesOf(FIXTURES.guardian), capabilities: withheld('diffStats') }, 'x');
    expect(face.role).toBeUndefined();
    expect(face.tagline).toBeUndefined();
  });

  it('leaves "since" off when the joined date is unknown', () => {
    expect(cardFace({ ...sourcesOf(FIXTURES.guardian), joinedAt: null }, 'x').since).toBeUndefined();
  });

  it('shows the first three stats on offer by default', () => {
    expect(CARD_STATS).toBe(3);
    expect(cardFace(sourcesOf(FIXTURES.guardian), 'x').stats).toEqual(
      cardStats(sourcesOf(FIXTURES.guardian)).slice(0, 3),
    );
  });
});

describe('the card stats', () => {
  it('offers six of the reader’s figures, in the card’s order, with the unit split off', () => {
    expect(cardStats(sourcesOf(FIXTURES.guardian))).toEqual([
      { id: 'merged', value: '34', label: 'merge requests' },
      { id: 'reviews', value: '103', label: 'reviews' },
      { id: 'people', value: '22', label: 'people you built with' },
      { id: 'streak', value: '14', unit: 'days', label: 'longest streak' },
      { id: 'haul', value: '23', unit: 'days', label: 'longest haul' },
      { id: 'fastest', value: '48', unit: 'min', label: 'fastest merge' },
    ]);
  });

  it('speaks of one in the singular', () => {
    const stats = cardStats(sourcesOf(FIXTURES.minimum));
    expect(stats.slice(0, 3)).toEqual([
      { id: 'merged', value: '1', label: 'merge request' },
      { id: 'reviews', value: '0', label: 'reviews' },
      { id: 'people', value: '1', label: 'person you built with' },
    ]);
    expect(stats.find(({ id }) => id === 'streak')).toEqual({
      id: 'streak',
      value: '1',
      unit: 'day',
      label: 'longest streak',
    });
  });

  it('writes big figures with separators and long ones in days', () => {
    const stats = cardStats(sourcesOf(FIXTURES.maximum));
    expect(stats[0]).toEqual({ id: 'merged', value: '1,362', label: 'merge requests' });
    expect(stats.find(({ id }) => id === 'fastest')).toMatchObject({ value: '12', unit: 'min' });
  });

  it('shows a merge faster than a minute as under one, never a floored minute', () => {
    const stats = cardStats({ ...sourcesOf(FIXTURES.maximum), fastestMergeHours: 0 });
    expect(stats.find(({ id }) => id === 'fastest')).toMatchObject({ value: '<1', unit: 'min' });
  });

  it('offers no stat the run could not work out, never a zero in its place', () => {
    const stats = cardStats({
      ...sourcesOf(FIXTURES.guardian),
      longestStreak: null,
      longestOpen: null,
      fastestMergeHours: null,
    });
    expect(stats.map(({ id }) => id)).toEqual(['merged', 'reviews', 'people']);
  });
});

describe('the stats the reader picks', () => {
  it('shows the picked stats in the card’s order, whatever order they were picked in', () => {
    const face = cardFace(sourcesOf(FIXTURES.guardian), 'x', ['fastest', 'merged', 'streak']);
    expect(face.stats.map(({ id }) => id)).toEqual(['merged', 'streak', 'fastest']);
  });

  it('shows no stats when none are picked', () => {
    expect(cardFace(sourcesOf(FIXTURES.guardian), 'x', []).stats).toEqual([]);
  });

  it('skips a picked stat this run withheld, rather than showing it as zero', () => {
    const face = cardFace({ ...sourcesOf(FIXTURES.guardian), fastestMergeHours: null }, 'x', ['merged', 'fastest']);
    expect(face.stats.map(({ id }) => id)).toEqual(['merged']);
  });
});
