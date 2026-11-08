export type G2 = CanvasRenderingContext2D;

export const wrapX = (x: number, w: number) => (((x % w) + w) % w) - w;

export const rect = (g: G2, x: number, y: number, w: number, h: number, col: string) => {
  g.fillStyle = col;
  g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
};
