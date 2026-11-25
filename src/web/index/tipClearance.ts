export const STEM = 26;
const GAP = 8;

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const clearOfCaption = (
  tip: { x: number; y: number; width: number; height: number },
  caption: Box | undefined,
): { y: number; stem: number } => {
  const top = tip.y - STEM - 4 - tip.height;
  const across = caption && tip.x + tip.width / 2 > caption.left && tip.x - tip.width / 2 < caption.right;
  const lowest = caption ? caption.bottom + GAP : Number.NEGATIVE_INFINITY;
  if (!across || top >= lowest) return { y: tip.y, stem: STEM };
  const shift = lowest - top;
  return { y: tip.y + shift, stem: Math.max(0, STEM - shift) };
};
