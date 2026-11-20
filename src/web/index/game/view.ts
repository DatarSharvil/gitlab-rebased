export const RW = 480;

export interface View {
  W: number;
  H: number;
  S: number;
}

const BAND = { low: 288, high: 420, aim: 300 } as const;

const SHORT_SCREEN = 520;

const wholeCeil = (value: number) => Math.ceil(value - 1e-6);

export const isShortScreen = (height: number) => height < SHORT_SCREEN;

export const viewOf = (width: number, height: number, dpr = 1): View => {
  const device = height * dpr;
  const k = device / BAND.aim;
  const low = Math.max(1, Math.floor(k));
  const high = Math.max(1, Math.ceil(k));
  const inBand = (scale: number) => device / scale >= BAND.low && device / scale <= BAND.high;
  let scale: number;
  if (isShortScreen(height)) {
    const fits = [low, high].filter(inBand);
    scale = fits.length
      ? fits.sort((a, b) => Math.abs(device / a - BAND.aim) - Math.abs(device / b - BAND.aim))[0]
      : Math.max(1, Math.round(k));
  } else scale = inBand(low) ? low : inBand(high) ? high : low;
  const S = Math.max(1 / dpr, Math.min(5, scale / dpr));
  return { W: wholeCeil(width / S), H: wholeCeil(height / S), S };
};

export const screenRatio = (): number => window.devicePixelRatio || 1;

export const fitView = (element: HTMLElement): View => viewOf(element.clientWidth, element.clientHeight, screenRatio());

export const sameView = (a: View, b: View) => a.W === b.W && a.H === b.H && a.S === b.S;

export const cssSize = ({ W, H, S }: View) => ({ width: `${W * S}px`, height: `${H * S}px` });
