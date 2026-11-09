import { describe, expect, it } from 'vitest';
import { cellsOf } from './gateField';
import { drawOpening } from './opening';
import type { G2 } from './paint';

const recorder = (calls: string[]) =>
  new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) =>
      key in target ? target[key] : (...args: unknown[]) => calls.push(`${String(key)}(${args.join(',')})`),
    set: (target, key, value) => {
      target[key] = value;
      return true;
    },
  }) as unknown as G2;

describe('drawOpening', () => {
  it('clears what the frame before left, so the ring moves out rather than piling up', () => {
    const [W, H] = [480, 300];
    const calls: string[] = [];
    const scratch = { getContext: () => recorder([]) } as unknown as HTMLCanvasElement;

    drawOpening(recorder(calls), scratch, { W, H, cells: cellsOf(W, H) }, 0.5, { x: 100, y: 200 });

    const cleared = calls.indexOf(`clearRect(0,0,${W},${H})`);
    expect(cleared).toBeGreaterThanOrEqual(0);
    expect(cleared).toBeLessThan(calls.findIndex((call) => call.startsWith('fillRect')));
  });
});
