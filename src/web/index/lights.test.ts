import { describe, expect, it } from 'vitest';
import { coverStage } from './frames/coverStage';
import { yourCardStage } from './frames/yourCardStage';
import { type Burst, sceneLights } from './lights';
import { COOL, PEACH, type Rgb } from './palette';
import { ROAD_LEVEL } from './road';
import { type FrameStage, stageGeometry } from './stage';
import { storyMotion } from './stageTween';
import type { StoryScene } from './storyPainter';

const room = (part?: number): FrameStage => ({
  label: 'a room',
  side: 'right',
  road: ROAD_LEVEL,
  backdrop: 'forest',
  part,
});

const BLANK: FrameStage = { label: '', side: 'right' };

const STORY = [coverStage(), ...[1, 2, 3, 4, 5, 6, 7, 8].map(room), room(), BLANK, BLANK, yourCardStage()];

const VILLAGE = 9;

const lit = () => {
  const lights = sceneLights();
  return (frame: number, at: Partial<StoryScene> = {}) => {
    const scene: StoryScene = {
      stages: STORY,
      frame,
      progress: 1,
      width: 1440,
      height: 900,
      ratio: 1,
      time: 0,
      still: false,
      forced: false,
      ...at,
    };
    const geometry = stageGeometry(scene.width, scene.height);
    return lights(scene, geometry, storyMotion(scene, geometry));
  };
};

describe('the story’s lights', () => {
  it('twinkle in the forest on the cover, and nowhere after it', () => {
    const at = lit();

    expect(at(0).twinkles).not.toEqual([]);
    expect(STORY.slice(1).flatMap((_, frame) => at(frame + 1).twinkles)).toEqual([]);
  });

  it('rise once from the trees as each part arrives, in that part’s ink, from the first set’s to the last’s', () => {
    const at = lit();
    const seen = new Set<Burst>();
    const fired: { frame: number; ink: Rgb }[] = [];
    let time = 0;
    for (const frame of STORY.keys()) {
      for (let tick = 0; tick < 5; tick++) {
        time += 0.1;
        for (const burst of at(frame, { time }).bursts) {
          if (!seen.has(burst)) fired.push({ frame, ink: burst.ink });
          seen.add(burst);
        }
      }
    }

    expect(fired.map(({ frame }) => frame)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(new Set(fired.map(({ ink }) => String(ink))).size).toBe(8);
    expect([fired[0]?.ink, fired[7]?.ink]).toEqual([PEACH, COOL]);
  });
});

describe('the story’s copy veil', () => {
  it('stands behind the copy column, crossing over as the copy changes sides', () => {
    const at = lit();
    const stages = [coverStage(), room(1), { ...room(2), side: 'left' as const }];
    const share = (progress: number) => at(2, { stages, progress }).copyOnLeft;

    expect([share(0), share(1)]).toEqual([1, 0]);
    expect(share(0.2)).toSatisfy((onLeft: number) => onLeft > 0 && onLeft < 1);
  });
});

describe('the story under reduced motion', () => {
  it('shows each frame settled, its head where it rests, with no burst and no twinkle', () => {
    const still = lit();
    const settled = (frame: number) => lit()(frame).head;
    let time = 0;
    for (const frame of STORY.keys()) {
      time += 1;
      const shown = still(frame, { still: true, progress: 0.3, time });

      expect(shown.head).toEqual(settled(frame));
      expect(shown.bursts).toEqual([]);
      expect(shown.twinkles).toEqual([]);
    }
  });
});

describe('the story’s lead block', () => {
  it('stands on every frame down to the village, and on every step between two', () => {
    const at = lit();
    const steps = [...STORY.keys()]
      .filter((frame) => frame <= VILLAGE)
      .flatMap((frame) => [0, 0.3, 0.6, 1].map((progress) => at(frame, { progress })));

    expect(steps.filter(({ head }) => head === undefined)).toEqual([]);
  });

  it('leaves the road at the village, standing nowhere on the blank stage after it', () => {
    const at = lit();

    expect([...STORY.keys()].filter((frame) => frame > VILLAGE).map((frame) => at(frame).head)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('rings on a service page once the run is gathered whole', () => {
    const opening = { stages: [coverStage(), room()], frame: 0 };

    expect(lit()(0, { ...opening, gathering: { kind: 'sets', done: 4, of: 9, held: false } }).head?.ring).toBe(false);
    expect(lit()(0, { ...opening, gathering: { kind: 'whole', of: 9 } }).head?.ring).toBe(true);
  });
});
