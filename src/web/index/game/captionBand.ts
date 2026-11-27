export interface Band {
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
}

export const bandOf = (
  caption: { left: number; top: number; width: number; height: number },
  origin: { left: number; top: number },
  scale: number,
): Band => {
  const x = Math.floor((caption.left - origin.left) / scale);
  const y = Math.floor((caption.top - origin.top) / scale);
  return {
    x,
    y,
    w: Math.ceil((caption.left + caption.width - origin.left) / scale) - x,
    h: Math.ceil((caption.top + caption.height - origin.top) / scale) - y,
    alpha: 1,
  };
};
