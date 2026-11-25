export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const CLEARANCE = 18;
const GAP = 8;

export const nearRunner = (
  toast: { width: number; height: number },
  runner: Box,
  caption: readonly Box[],
  frame: Box,
  ownRow: boolean,
): { left: number; top: number } => {
  const at = (left: number, top: number): Box => {
    const x = Math.min(Math.max(left, frame.left), frame.right - toast.width);
    const y = Math.min(Math.max(top, frame.top), frame.bottom - toast.height);
    return { left: x, top: y, right: x + toast.width, bottom: y + toast.height };
  };
  const meets = (box: Box, line: Box) =>
    box.top < line.bottom + GAP &&
    box.bottom + GAP > line.top &&
    (ownRow || (box.left < line.right + GAP && box.right + GAP > line.left));
  const clashes = (box: Box) => caption.filter((line) => meets(box, line));
  const covers = (box: Box) =>
    box.left < runner.right && box.right > runner.left && box.top < runner.bottom && box.bottom > runner.top;

  const centre = (runner.left + runner.right - toast.width) / 2;
  const above = at(centre, runner.top - CLEARANCE - toast.height);
  const below = at(centre, runner.bottom + CLEARANCE);
  let aside = above;
  for (let clash = clashes(aside); clash.length > 0; clash = clashes(aside)) {
    const next = ownRow
      ? at(aside.left, Math.max(...clash.map((line) => line.bottom)) + GAP)
      : at(Math.max(...clash.map((line) => line.right)) + GAP, aside.top);
    if (next.left === aside.left && next.top === aside.top) break;
    aside = next;
  }
  const spot = [above, aside, below].find((box) => clashes(box).length === 0 && !covers(box)) ?? aside;
  return { left: spot.left, top: spot.top };
};
