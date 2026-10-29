import { type ArchetypeFigures, archetype } from '../archetype';
import type { Rgb } from '../palette';
import { ROAD_LEVEL } from '../road';
import { type ArtPixel, type FrameStage, type StageMark, smooth } from '../stage';
import { type BuilderScene, builderScene, SCENE, SCENE_INKS, type ScenePoint } from './builderScene';

export const WINDOW = { left: 8, right: 102, top: 12, bottom: 83 } as const;

const BORDER: Rgb = [124, 112, 176];

const TWINKLE = { depth: 0.45, rate: 0.7, spread: 0.37 } as const;

const FLOOR = -5;

const columns = WINDOW.right - WINDOW.left + 1;
const edge = (columns + 1) / 2;
const offsetX = (x: number) => x - WINDOW.left - (columns - 1) / 2;
const offsetY = (y: number) => y - WINDOW.bottom + FLOOR - 1;
const inWindow = ({ x, y }: ScenePoint) =>
  x >= WINDOW.left && x <= WINDOW.right && y >= WINDOW.top && y <= WINDOW.bottom;
const inkAt = ({ cells }: BuilderScene, { x, y }: ScenePoint) => SCENE_INKS[cells[y * SCENE.width + x]];

const framePixels = (): ArtPixel[] => {
  const top = offsetY(WINDOW.top) - 1;
  const pixels: ArtPixel[] = [];
  for (let x = -edge; x <= edge; x++) {
    pixels.push({ x, y: top, colour: BORDER }, { x, y: FLOOR, colour: BORDER });
  }
  for (let y = top + 1; y < FLOOR; y++) {
    pixels.push({ x: -edge, y, colour: BORDER }, { x: edge, y, colour: BORDER });
  }
  return pixels;
};

const scenePixels = (scene: BuilderScene): ArtPixel[] => {
  const starred = new Set(scene.stars.map(({ x, y }) => `${x},${y}`));
  const pixels: ArtPixel[] = [];
  for (let y = WINDOW.top; y <= WINDOW.bottom; y++) {
    for (let x = WINDOW.left; x <= WINDOW.right; x++) {
      if (!starred.has(`${x},${y}`)) pixels.push({ x: offsetX(x), y: offsetY(y), colour: inkAt(scene, { x, y }) });
    }
  }
  return pixels;
};

const starPixels = (scene: BuilderScene, time: number): ArtPixel[] =>
  scene.stars.filter(inWindow).map((star, index) => ({
    x: offsetX(star.x),
    y: offsetY(star.y),
    colour: inkAt(scene, star),
    alpha: 1 - TWINKLE.depth * Math.sin(time * (TWINKLE.rate + (index % 5) * TWINKLE.spread)) ** 2,
  }));

export const builderTypeStage = (figures: ArchetypeFigures): FrameStage => {
  const type = archetype(figures);
  const scene = builderScene(type?.key ?? null);
  const still = [...framePixels(), ...scenePixels(scene)];
  const at = { x: 0, y: ROAD_LEVEL, colour: BORDER };
  return {
    label: type ? `${type.title}'s scene, framed, with you beside it` : 'A framed scene with you beside it',
    side: 'right',
    road: ROAD_LEVEL,
    backdrop: 'stars',
    marks: ({ arrive, time }): StageMark[] => {
      const alpha = smooth(arrive);
      return [
        { kind: 'pixels', ...at, alpha, pixels: still },
        { kind: 'pixels', ...at, alpha, pixels: starPixels(scene, time) },
      ];
    },
  };
};
