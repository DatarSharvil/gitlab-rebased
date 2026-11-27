import { gateStill } from '../index/game/gate';
import type { CanvasOf } from '../index/game/kitDither';
import { cssSize, fitView } from '../index/game/view';

export const GATE_BACKDROP = 'gate-backdrop';

interface Still {
  url: string;
  size: string;
}

let drawn: Promise<Still | undefined> | undefined;

const canvasOf: CanvasOf = (width, height) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

const drawStill = (): Promise<Still | undefined> => {
  const view = fitView(document.documentElement);
  const { width, height } = cssSize(view);

  return new Promise((done) =>
    gateStill(canvasOf, view.W, view.H).toBlob((still) =>
      done(still ? { url: URL.createObjectURL(still), size: `${width} ${height}` } : undefined),
    ),
  );
};

export const paintGateBackdrop = async (backdrop: HTMLElement | null): Promise<void> => {
  if (!backdrop) return;
  drawn ??= drawStill();
  const still = await drawn;
  if (!still) return;
  backdrop.style.backgroundImage = `url(${still.url})`;
  backdrop.style.backgroundSize = still.size;
};
