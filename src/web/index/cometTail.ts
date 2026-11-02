import { spark } from './canvasPixels';
import { CORE, STAR_INKS } from './leadLayer';
import { css } from './palette';
import { type GridPoint, lerp, type StageGeometry } from './stage';
import { hash2 } from './stageLayouts';
import { type Walk, worldOnScreen } from './stageTween';
import type { Layer } from './storyPainter';

const TAIL = { life: 0.5, length: 9, apart: 0.3, clear: 1.5, scatter: 4.5, drift: 1.5, twinkle: 18 };

interface Sparkle extends GridPoint {
  born: number;
  seed: number;
  out: GridPoint;
}

const onRoad = (walk: Walk, { x, y }: GridPoint) => Math.abs(walk.world.roadX(y) - x) < 0.01;

export const cometTail = () => {
  let sparkles: Sparkle[] = [];
  let last: (GridPoint & { time: number }) | undefined;
  let world = '';
  let travelled = 0;
  let seeds = 0;

  const forget = () => {
    sparkles = [];
    last = undefined;
    travelled = 0;
  };

  const follow = (walk: Walk, head: GridPoint, time: number) => {
    const from = last;
    last = { ...head, time };
    if (!from || time < from.time) return;
    const far = Math.hypot(head.x - from.x, head.y - from.y);
    if (!far) return;
    const road = onRoad(walk, from) && onRoad(walk, head);
    const across = { x: (from.y - head.y) / far, y: (head.x - from.x) / far };
    const first = TAIL.apart - travelled;
    const skipped = Math.max(0, Math.ceil((far - TAIL.length - first) / TAIL.apart));
    for (let along = first + skipped * TAIL.apart; along <= far; along += TAIL.apart) {
      const done = along / far;
      const y = lerp(from.y, head.y, done);
      const seed = seeds++;
      const x = road ? walk.world.roadX(y) : lerp(from.x, head.x, done);
      const side = (hash2(seed, 1) - 0.5) * 2;
      const out = { x: across.x * Math.sign(side), y: across.y * Math.sign(side) };
      const spread = side * TAIL.scatter;
      sparkles.push({
        x: x + across.x * spread,
        y: y + across.y * spread,
        born: lerp(from.time, time, done),
        seed,
        out,
      });
    }
    travelled = (travelled + far) % TAIL.apart;
  };

  return (
    walk: Walk | undefined,
    head: GridPoint | undefined,
    geometry: StageGeometry,
    time: number,
    still: boolean,
  ): Layer | undefined => {
    if (still || !walk || !head) {
      forget();
      return undefined;
    }
    const key = `${walk.world.cell}:${walk.world.columns}`;
    if (key !== world) forget();
    world = key;
    follow(walk, head, time);
    sparkles = sparkles.filter(
      ({ x, y, born }) => time - born < TAIL.life && Math.hypot(x - head.x, y - head.y) <= TAIL.length,
    );
    const shown = sparkles.flatMap((sparkle) => {
      const drift = (TAIL.drift * (time - sparkle.born)) / TAIL.life;
      const at = { x: sparkle.x + sparkle.out.x * drift, y: sparkle.y + sparkle.out.y * drift };
      return Math.hypot(at.x - head.x, at.y - head.y) >= TAIL.clear ? [{ ...sparkle, ...at }] : [];
    });
    if (!shown.length) return undefined;
    const { cell } = walk.world;
    const pixel = Math.max(2, Math.round(cell / 2));
    return {
      alpha: walk.alpha,
      draw: (context) => {
        const base = context.globalAlpha;
        const blink = Math.floor(time * TAIL.twinkle);
        for (const sparkle of shown) {
          const age = (time - sparkle.born) / TAIL.life;
          const lit = hash2(sparkle.seed, blink) > 0.3 ? 1 : 0.35;
          const { x, y } = worldOnScreen(walk, geometry, sparkle);
          const [left, top] = [Math.round(x - pixel / 2), Math.round(y - pixel / 2)];
          context.fillStyle = css(STAR_INKS[sparkle.seed % STAR_INKS.length] ?? CORE);
          spark(context, left, top, pixel, age < 0.5 && sparkle.seed % 3 === 0 ? 1 : 0, base * lit * (1 - age) ** 1.5);
        }
        context.globalAlpha = base;
      },
    };
  };
};
