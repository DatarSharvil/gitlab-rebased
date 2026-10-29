import { backdropInk, backdropTile } from './backdrop';
import { fogOf, type Light, lightAt } from './fog';
import { backdropPixel, backdropShift } from './fogLayers';
import { doneOf, type Gathering, inkOf, inkStops, LONGEST_STEP, meterClock, meterHead, showsARun } from './meter';
import { BG, css, INK, mix, type Rgb, TANUKI_ORANGE, WHITE } from './palette';
import { breath, type GridPoint, lerp, type StageGeometry, smoother } from './stage';
import { leadLayer } from './stageLayers';
import { hash2 } from './stageLayouts';
import { LEAD_SIZE, type StageMotion, walkedTo } from './stageTween';
import type { Layer, StoryScene } from './storyPainter';

const POINTS_PER_SET = { wide: 14, narrow: 9 };
const TRAVEL = 1.6;
const STAGGER = 0.8;
const ENTRANCE = 0.3;
const GLIDE = 0.06;
const DIMS = 0.05;
const SEEN = 0.45;
const TWINKLING = 0.3;
const VEIL = { copy: 0.88, dim: 0.5 };

interface Tree extends GridPoint {
  id: number;
}

interface Rising {
  from: GridPoint;
  since: number;
  ink: Rgb;
}

interface Point extends GridPoint {
  colour: Rgb;
  alpha: number;
}

let tops: readonly (readonly [number, number])[] | undefined;

const treetops = () => {
  const tile = backdropTile('forest');
  const at = (x: number, y: number) => backdropInk(tile, x, y) !== undefined;
  tops ??= Array.from(
    { length: tile.size * tile.size },
    (_, index) => [index % tile.size, Math.floor(index / tile.size)] as const,
  ).filter(([x, y]) => at(x, y) && !at(x, y - 1) && !at(x - 1, y) && !at(x + 1, y));
  return tops;
};

const treesSeen = (geometry: StageGeometry, shift: number, lights: readonly Light[], above: number) => {
  const pixel = backdropPixel(geometry);
  const { size } = backdropTile('forest');
  const columns = Math.ceil(geometry.width / pixel);
  const rows = Math.floor(above / pixel);
  const trees: Tree[] = [];
  for (const [left, top] of treetops()) {
    for (let column = (((left - shift) % size) + size) % size; column < columns; column += size) {
      for (let row = top; row < rows; row += size) {
        const tree = { x: (column + 0.5) * pixel, y: (row + 0.5) * pixel, id: row * size + left };
        if (lightAt(lights, tree.x, tree.y).level >= SEEN) trees.push(tree);
      }
    }
  }
  return trees;
};

const squares =
  (points: readonly Point[], pixel: number): Layer['draw'] =>
  (context) => {
    for (const { x, y, colour, alpha } of points) {
      if (alpha <= 0.01) continue;
      context.fillStyle = css(colour, Math.min(1, alpha));
      context.fillRect(
        Math.round(x / pixel) * pixel - (pixel - 1) / 2,
        Math.round(y / pixel) * pixel - (pixel - 1) / 2,
        pixel - 1,
        pixel - 1,
      );
    }
  };

const veils = ({ width, height, mobile }: StageGeometry, dim: number): Layer[] => [
  {
    blend: 'destination-out',
    draw: (context) => {
      const veil = mobile
        ? context.createLinearGradient(0, 0, 0, height * 0.5)
        : context.createLinearGradient(0, 0, width * 0.55, 0);
      veil.addColorStop(0, css(BG, VEIL.copy));
      veil.addColorStop(0.55, css(BG, VEIL.copy));
      veil.addColorStop(1, css(BG, 0));
      context.fillStyle = veil;
      context.fillRect(0, 0, width, height);
    },
  },
  {
    alpha: dim * VEIL.dim,
    blend: 'destination-out',
    draw: (context) => {
      context.fillStyle = css(BG);
      context.fillRect(0, 0, width, height);
    },
  },
];

interface MeterShown {
  drift: number;
  motion: StageMotion;
  veils: Layer[];
  layers: Layer[];
}

export const meterLayers = () => {
  const clock = meterClock();
  let drift = 0;
  let last: number | undefined;
  let head: number | undefined;
  let dim = 0;
  let landed: number | undefined;
  let rising: Rising[] = [];

  return (
    { stages, frame, progress, time, still }: StoryScene,
    gathering: Gathering,
    geometry: StageGeometry,
    motion: StageMotion,
  ): MeterShown => {
    const before = { drift, time: last ?? time };
    drift = clock(time, gathering);
    last = time;
    const eased = (rate: number, passed: number) =>
      still ? 1 : 1 - (1 - rate) ** (Math.min(passed, LONGEST_STEP) * 60);
    const { unit, middle, mobile } = geometry;
    const target = meterHead(geometry, gathering);
    head = target === undefined || head === undefined ? target : lerp(head, target, eased(GLIDE, drift - before.drift));
    dim = lerp(dim, showsARun(gathering) ? 1 : 0, eased(DIMS, time - before.time));
    const walk = motion.walk;
    if (!showsARun(gathering) || head === undefined || !walk) {
      return { drift, motion, veils: veils(geometry, dim), layers: [] };
    }

    const world = (x: number) => walk.camera + (x - motion.x) / unit;
    const stops = inkStops(geometry, gathering).map(({ x, ink, lit }) => ({ at: world(x), ink, lit }));
    const walked = walkedTo(motion, world(head), stops);
    const road = walked.head?.y ?? 0;
    const at = { x: head, y: middle + road * unit };
    const fog = fogOf(stages, frame, progress, geometry, walked);
    const trees = treesSeen(geometry, backdropShift(fog.step, drift, still), fog.lights, at.y);
    const done = doneOf(gathering);
    if (landed === undefined || done < landed) {
      landed = done;
      rising = [];
    }
    for (let set = landed; set < done && !still; set++) {
      for (let point = 0; point < POINTS_PER_SET[mobile ? 'narrow' : 'wide']; point++) {
        const from = trees[Math.floor(hash2(set * 97 + point, 13) * trees.length)];
        const since = drift + (set - landed) * ENTRANCE + hash2(set, point * 7) * STAGGER;
        if (from) rising.push({ from, since, ink: inkOf(set, gathering.of) });
      }
    }
    landed = done;
    rising = rising.filter(({ since }) => drift - since < TRAVEL);

    const risen = rising.flatMap(({ from, since, ink }): Point[] => {
      const along = (drift - since) / TRAVEL;
      if (along < 0) return [];
      const travelled = smoother(along);
      const bend = Math.sin(Math.PI * travelled) * 0.18;
      return [
        {
          x: lerp(from.x, at.x, travelled) - (at.y - from.y) * bend,
          y: lerp(from.y, at.y, travelled) + (at.x - from.x) * bend,
          colour: mix(ink, WHITE, 0.3 * travelled),
          alpha: Math.min(1, along * 8) * (1 - smoother((along - 0.85) / 0.15)),
        },
      ];
    });
    const twinkles = (gathering.kind === 'queued' ? trees : [])
      .filter(({ id }) => hash2(id, 29) < TWINKLING)
      .map(({ x, y, id }) => ({
        x,
        y,
        colour: INK,
        alpha: still ? 0.5 : 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(drift * 1.3 + 2 * Math.PI * hash2(id, 31))),
      }));
    const lead = {
      x: head / unit,
      y: road,
      colour: TANUKI_ORANGE,
      ring: gathering.kind === 'whole' ? 1 : 0,
      alpha: 1,
      size: LEAD_SIZE * (still ? 1 : breath(drift)),
    };
    return {
      drift,
      motion: walked,
      veils: veils(geometry, dim),
      layers: [
        { draw: squares([...twinkles, ...risen], backdropPixel(geometry)) },
        leadLayer({ geometry, x: 0 }, lead, still),
      ],
    };
  };
};
