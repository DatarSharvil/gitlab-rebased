const LONGEST_STEP = 0.05;

export interface FrameLoop {
  start: () => void;
  stop: () => void;
  readonly running: boolean;
}

export const frameLoop = (step: (dt: number) => void): FrameLoop => {
  let handle = 0;
  let last = 0;
  const frame = (time: number) => {
    const dt = Math.min(LONGEST_STEP, (time - last) / 1000 || 0);
    last = time;
    handle = -1;
    step(dt);
    if (handle === -1) handle = requestAnimationFrame(frame);
  };
  return {
    start: () => {
      if (handle) return;
      last = performance.now();
      handle = requestAnimationFrame(frame);
    },
    stop: () => {
      if (handle > 0) cancelAnimationFrame(handle);
      handle = 0;
    },
    get running() {
      return handle !== 0;
    },
  };
};
