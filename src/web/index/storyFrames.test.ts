import { describe, expect, it } from 'vitest';
import { storyStages, trespasses } from '../testing/stage';
import { FIXTURE_YEAR, FIXTURES } from './frames/figureFixtures';
import { stageGeometry } from './stage';
import { headOnScreen, stageMotion } from './stageTween';
import { eyebrowOf, storyFrames } from './storyFrames';
import { announcement } from './storySteps';
import { pinnedStage } from './timeline';

const context = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const frames = storyFrames(FIXTURES.guardian.figures, context);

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

  it('stands the crew unnumbered between the climb and the hearts once Duo reviewed one merge request', () => {
    const crewed = storyFrames({ ...FIXTURES.guardian.figures, duoReviewedMRs: 1 }, context);

    expect(crewed.map(({ id }) => id).slice(7, 10)).toEqual(['climb', 'crew', 'hearts']);
    expect(crewed.filter(({ id }) => id === 'crew').map(eyebrowOf)).toEqual(['THE CREW']);
    expect(crewed.filter(({ id }) => id === 'hearts').map(eyebrowOf)).toEqual(['THE HEARTS  08 / 08']);
    expect(crewed.map(({ label }, index) => announcement(index, crewed.length, label, '')).slice(8, 10)).toEqual([
      'Part 9 of 14: The crew',
      'Part 10 of 14: The hearts',
    ]);
  });

  it('gives the crew a room on the climb’s rock, the rooms after it changing sides', () => {
    const crewed = storyFrames({ ...FIXTURES.guardian.figures, duoReviewedMRs: 12 }, context);
    const sides = Object.fromEntries(crewed.map(({ id, stage }) => [id, stage.side]));

    expect(crewed.find(({ id }) => id === 'crew')?.stage).toMatchObject({ road: expect.any(Number), ground: 'rock' });
    expect(sides).toMatchObject({ climb: 'right', crew: 'left', hearts: 'right', 'build-with-gitlab': 'left' });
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

  it('lays each room on the ground of its place, and the cover and the blank stage on none', () => {
    expect(Object.fromEntries(frames.map(({ id, stage }) => [id, stage.ground]))).toEqual({
      cover: undefined,
      start: 'meadow',
      bridge: 'meadow',
      mine: 'under',
      meadow: 'meadow',
      camp: 'forest',
      garden: 'field',
      climb: 'rock',
      hearts: 'meadow',
      'build-with-gitlab': 'village',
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

describe('on a phone, where the copy stacks above each room', () => {
  const PHONES = [
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 767, height: 1024 },
  ];

  it.each(Object.keys(FIXTURES) as (keyof typeof FIXTURES)[])(
    'keeps every room’s art and labels on the screen and its labels off the road, for %s',
    (fixture) => {
      const stages = storyStages(FIXTURES[fixture].figures);
      const found = stages.flatMap((stage, index) =>
        stage?.road === undefined
          ? []
          : PHONES.flatMap((phone) =>
              trespasses(stages, index, phone).map((what) => `${stage.label} at ${phone.width}: ${what}`),
            ),
      );
      expect(found).toEqual([]);
    },
  );
});

describe('the lead block at each room’s landing', () => {
  const PHONE_COPY = 0.5;
  const MARGIN = 24;

  it.each(Object.entries(FIXTURES))(
    'rests on a focus in every room for the %s, on screen and clear of the copy',
    (_, fixture) => {
      const story = storyFrames(fixture.figures, { reader: fixture.subject, gitlabYear: FIXTURE_YEAR });
      const stages = story.map(({ stage }) => stage);
      for (const { width, height } of [
        { width: 1440, height: 1024 },
        { width: 390, height: 844 },
      ]) {
        const geometry = stageGeometry(width, height);
        for (const [index, { id, stage, length }] of story.entries()) {
          if (stage.road === undefined) continue;
          expect(stage.focus, id).toBeDefined();
          const motion = stageMotion(stages, index, pinnedStage(0.6, length), geometry, false);
          const head = headOnScreen(motion, geometry) ?? { x: Number.NaN, y: Number.NaN };
          const side = motion.walk?.world.rooms[index]?.side;
          expect(head.x, `${id} at ${width}`).toBeGreaterThan(MARGIN);
          expect(head.x, `${id} at ${width}`).toBeLessThan(width - MARGIN);
          expect(head.y, `${id} at ${width}`).toBeGreaterThan(MARGIN);
          expect(head.y, `${id} at ${width}`).toBeLessThan(height - MARGIN);
          if (geometry.mobile) expect(head.y, `${id} below the copy`).toBeGreaterThan(height * PHONE_COPY);
          else if (side === 'right') expect(head.x, `${id} right of the copy`).toBeGreaterThan(width / 2);
          else expect(head.x, `${id} left of the copy`).toBeLessThan(width / 2);
        }
      }
    },
  );
});
