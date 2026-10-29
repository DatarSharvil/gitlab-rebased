import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES } from './frames/figureFixtures';
import { eyebrowOf, storyFrames } from './storyFrames';

const frames = storyFrames(FIXTURES.guardian.figures, {
  reader: FIXTURES.guardian.subject,
  gitlabYear: FIXTURE_YEAR,
});

describe('the Rebased story frames', () => {
  it('opens on the cover, walks the quest map’s frames in its order, and closes on the main road', () => {
    expect(frames.map(({ id, label }) => [id, label])).toEqual([
      ['cover', 'Cover'],
      ['start', 'The start'],
      ['road', 'The road'],
      ['trail', 'The trail'],
      ['meadow', 'The meadow'],
      ['camp', 'The camp'],
      ['range', 'The range'],
      ['climb', 'The climb'],
      ['hearts', 'The hearts'],
      ['build-with-gitlab', 'Build with GitLab'],
      ['builder-type', 'Your builder type'],
      ['main-road', 'The main road'],
    ]);
  });

  it('numbers the eight parts of the journey, and not the frames that close it', () => {
    expect(frames.map(({ stage }) => stage.part)).toEqual([
      undefined,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('names each part in its eyebrow as the source does', () => {
    expect(frames.map(eyebrowOf).slice(1, 4)).toEqual([
      'THE START  01 / 08',
      'THE ROAD  02 / 08',
      'THE TRAIL  03 / 08',
    ]);
    expect(frames.filter(({ id }) => id === 'build-with-gitlab').map(eyebrowOf)).toEqual(['BUILD WITH GITLAB']);
  });

  it('sets the copy where the source sets it: on the right for the road, the meadow and the climb', () => {
    const copyOnRight = frames.filter(({ stage }) => stage.side === 'left').map(({ id }) => id);
    expect(copyOnRight).toEqual(['road', 'meadow', 'climb']);
  });

  it('runs one road through every room, and none across the cover or the card', () => {
    expect(frames.map(({ stage }) => stage.road !== undefined)).toEqual([false, ...Array(10).fill(true), false]);
  });

  it('gives each room a backdrop for the fog to reveal, and the cover and the card none', () => {
    expect(Object.fromEntries(frames.map(({ id, stage }) => [id, stage.backdrop]))).toEqual({
      cover: undefined,
      start: 'forest',
      road: 'cells',
      trail: 'void',
      meadow: 'forest',
      camp: 'forest',
      range: 'stars',
      climb: 'stars',
      hearts: 'cells',
      'build-with-gitlab': 'void',
      'builder-type': 'stars',
      'main-road': undefined,
    });
  });

  it('ends on your card, which scrolls in whole and clears the stage for itself', () => {
    const card = frames.at(-1);
    expect(card).toMatchObject({ id: 'main-road', kind: 'your-card', flows: true });
    expect(card?.stage.scene).toBe('cleared');
  });

  it('describes every room for a screen reader', () => {
    for (const { stage } of frames.slice(1, -1)) expect(stage.label).not.toBe('');
  });
});
