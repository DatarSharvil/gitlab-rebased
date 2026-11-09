import { describe, expect, it } from 'vitest';
import { type StorybookIndex, visualShots } from './visualShots';

const indexOf = (...stories: [id: string, title: string, tags?: string[]][]): StorybookIndex => ({
  entries: Object.fromEntries(stories.map(([id, title, tags = []]) => [id, { type: 'story', id, title, tags }])),
});

describe('visualShots', () => {
  it("shoots every frame's stories and the card, and nothing else Storybook holds", () => {
    const { entries } = indexOf(
      ['frames-reach--minimum', 'Frames/Reach'],
      ['frames-your-card--guardian', 'Frames/Your card'],
      ['frames-your-card-imprint-card--pioneer', 'Frames/Your card/Imprint card'],
      ['homepage-story--guardian', 'Homepage story'],
      ['components-rebasedbutton--default', 'Components/RebasedButton'],
      ['service-index-signincard--signed-out', 'Service/index/SignInCard'],
    );
    const docs = { type: 'docs', id: 'frames-reach--docs', title: 'Frames/Reach' };

    expect(visualShots({ entries: { ...entries, [docs.id]: docs } })).toEqual([
      'frames-reach--minimum',
      'frames-your-card--guardian',
      'frames-your-card-imprint-card--pioneer',
    ]);
  });

  it("shoots every level's stories but the playable ones, which never hold still", () => {
    const index = indexOf(
      ['levels-boot--guardian', 'Levels/Boot'],
      ['levels-boot--arrival', 'Levels/Boot'],
      ['levels-boot--playable', 'Levels/Boot', ['live']],
    );

    expect(visualShots(index)).toEqual(['levels-boot--arrival', 'levels-boot--guardian']);
  });

  it('shoots the gate field every service page stands on, and none of the forms on it', () => {
    const index = indexOf(
      ['service-surface-storysurface--queued', 'Service/surface/StorySurface'],
      ['service-surface-gathersets--default', 'Service/surface/GatherSets'],
      ['service-index-signincard--signed-out', 'Service/index/SignInCard'],
    );

    expect(visualShots(index)).toEqual(['service-surface-storysurface--queued']);
  });

  it('shoots a story only one build has once, so one renamed or dropped is a difference rather than skipped', () => {
    const before = indexOf(['frames-reach--minimum', 'Frames/Reach'], ['frames-reach--sparse', 'Frames/Reach']);
    const after = indexOf(['frames-reach--sparse', 'Frames/Reach'], ['frames-reach--empty', 'Frames/Reach']);

    expect(visualShots(before, after)).toEqual([
      'frames-reach--empty',
      'frames-reach--minimum',
      'frames-reach--sparse',
    ]);
  });
});
