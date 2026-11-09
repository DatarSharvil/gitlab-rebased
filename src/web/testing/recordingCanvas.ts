export interface Drawn {
  call: string;
  args: unknown[];
  alpha: number;
  blend: GlobalCompositeOperation;
  fill: unknown;
  font?: string;
  align?: CanvasTextAlign;
}

const READ_BACK = 128;

const GRADIENT = { addColorStop: () => undefined };

const imageOf = (width: number, height: number, value = 0) => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4).fill(value),
});

export const recordingCanvas = (width = 0, height = 0): { canvas: HTMLCanvasElement; drawn: Drawn[] } => {
  const drawn: Drawn[] = [];
  const state: Record<string | symbol, unknown> = { globalAlpha: 1, globalCompositeOperation: 'source-over' };
  const saved: Record<string | symbol, unknown>[] = [];
  const context = new Proxy(state, {
    get: (_, name) => {
      if (name in state) return state[name];
      if (typeof name !== 'string') return undefined;
      return (...args: unknown[]) => {
        if (name === 'save') saved.push({ ...state });
        if (name === 'restore') Object.assign(state, saved.pop());
        if (name === 'createImageData') return imageOf(Number(args[0]), Number(args[1]));
        if (name === 'getImageData') return imageOf(Number(args[2]), Number(args[3]), READ_BACK);
        if (name === 'createLinearGradient' || name === 'createRadialGradient') return GRADIENT;
        if (name === 'createPattern') return { pattern: args[0] };
        drawn.push({
          call: name,
          args,
          alpha: Number(state.globalAlpha),
          blend: state.globalCompositeOperation as GlobalCompositeOperation,
          fill: name.startsWith('fill') ? state.fillStyle : undefined,
          ...(name === 'fillText' ? { font: String(state.font), align: state.textAlign as CanvasTextAlign } : {}),
        });
        return undefined;
      };
    },
    set: (_, name, value) => {
      state[name] = value;
      return true;
    },
  });
  const canvas = { width, height, getContext: () => context };
  return { canvas: canvas as unknown as HTMLCanvasElement, drawn };
};

export const recordingCanvasOf = (width: number, height: number): HTMLCanvasElement =>
  recordingCanvas(width, height).canvas;
