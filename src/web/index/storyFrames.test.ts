import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES } from './frames/figureFixtures';
import { eyebrowOf, storyFrames } from './storyFrames';
import { announcement } from './storySteps';

const frames = storyFrames(FIXTURES.guardian.figures, {
  reader: FIXTURES.guardian.subject,
  gitlabYear: FIXTURE_YEAR,
});

describe('the Rebased story frames', () => {
  it('opens on the cover, walks down the road to the question, and closes on the main road', () => {
    expect(frames.map(({ id, label }) => [id, label])).toEqual([
      ['cover', 'Cover'],
      ['start', 'The start'],
      ['bridge', 'The bridge'],
      ['mine', 'The mine'],
      ['meadow', 'The meadow'],
      ['camp', 'The camp'],
      ['garden', 'The garden'],
      ['climb', 'The climb'],
      ['hearts', 'The hearts'],
      ['build-with-gitlab', 'Build with GitLab'],
      ['question', 'The question'],
      ['builder-type', 'Your builder type'],
      ['main-road', 'The main road'],
    ]);
  });

  it('numbers the eight parts of the journey, and not the frames between or after them', () => {
    expect(Object.fromEntries(frames.map(({ id, stage }) => [id, stage.part]))).toEqual({
      cover: undefined,
      start: 1,
      bridge: 2,
      mine: 3,
      meadow: 4,
      camp: 5,
      garden: 6,
      climb: 7,
      hearts: 8,
      'build-with-gitlab': undefined,
      question: undefined,
      'builder-type': undefined,
      'main-road': undefined,
    });
  });

  it('names each part in its eyebrow as the source does', () => {
    expect(frames.map(eyebrowOf).slice(1, 4)).toEqual([
      'THE START  01 / 08',
      'THE BRIDGE  02 / 08',
      'THE MINE  03 / 08',
    ]);
    expect(frames.filter(({ id }) => id === 'hearts').map(eyebrowOf)).toEqual(['THE HEARTS  08 / 08']);
    expect(frames.filter(({ id }) => id === 'build-with-gitlab').map(eyebrowOf)).toEqual(['BUILD WITH GITLAB']);
    expect(frames.filter(({ id }) => id === 'question').map(eyebrowOf)).toEqual(['THE QUESTION']);
  });

  it('leaves the crew out for a reader Duo never reviewed for, and counts only the frames that are left', () => {
    expect(frames.map(({ id }) => id)).not.toContain('crew');
    expect(frames.map(({ label }, index) => announcement(index, frames.length, label, ''))).toEqual([
      'Part 1 of 13: Cover',
      'Part 2 of 13: The start',
      'Part 3 of 13: The bridge',
      'Part 4 of 13: The mine',
      'Part 5 of 13: The meadow',
      'Part 6 of 13: The camp',
      'Part 7 of 13: The garden',
      'Part 8 of 13: The climb',
      'Part 9 of 13: The hearts',
      'Part 10 of 13: Build with GitLab',
      'Part 11 of 13: The question',
      'Part 12 of 13: Your builder type',
      'Part 13 of 13: The main road',
    ]);
  });

  it('asks the question on its own before the builder type is revealed', () => {
    const question = frames.find(({ id }) => id === 'question');
    expect(question).toMatchObject({
      kind: 'copy',
      copy: { headline: ['So what kind of builder were you this year?'], body: [] },
    });
  });

  it('alternates the rooms down the road from the right, the copy taking the other side', () => {
    expect(frames.filter(({ stage }) => stage.road !== undefined).map(({ id, stage }) => [id, stage.side])).toEqual([
      ['start', 'right'],
      ['bridge', 'left'],
      ['mine', 'right'],
      ['meadow', 'left'],
      ['camp', 'right'],
      ['garden', 'left'],
      ['climb', 'right'],
      ['hearts', 'left'],
      ['build-with-gitlab', 'right'],
    ]);
  });

  it('runs one road through every room, and none across the cover or the blank stage after the village', () => {
    expect(frames.filter(({ stage }) => stage.road === undefined).map(({ id }) => id)).toEqual([
      'cover',
      'question',
      'builder-type',
      'main-road',
    ]);
  });

  it('gives the climb a longer stretch than the other rooms, as the source pauses before it', () => {
    expect(Object.fromEntries(frames.map(({ id, length }) => [id, length ?? 1]))).toMatchObject({
      meadow: 1,
      garden: 1,
      climb: 1.6,
      hearts: 1,
    });
  });

  it('gives each room a backdrop for the fog to reveal, and the cover and the blank stage none', () => {
    expect(Object.fromEntries(frames.map(({ id, stage }) => [id, stage.backdrop]))).toEqual({
      cover: undefined,
      start: 'forest',
      bridge: 'cells',
      mine: 'void',
      meadow: 'forest',
      camp: 'forest',
      garden: 'stars',
      climb: 'stars',
      hearts: 'cells',
      'build-with-gitlab': 'void',
      question: undefined,
      'builder-type': undefined,
      'main-road': undefined,
    });
  });

  it('ends on your card, which scrolls in whole and clears the stage for itself', () => {
    const card = frames.at(-1);
    expect(card).toMatchObject({ id: 'main-road', kind: 'your-card', flows: true });
    expect(card?.stage.scene).toBe('cleared');
  });

  it('describes every room for a screen reader', () => {
    for (const { stage } of frames.filter(({ stage }) => stage.road !== undefined)) expect(stage.label).not.toBe('');
  });
});
