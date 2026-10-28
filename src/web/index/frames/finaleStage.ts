import type { CellTarget, FrameStage } from '../stage';
import { besideEyebrow } from './coverStage';

export const finaleStage = (previous: FrameStage | undefined): FrameStage => {
  const left: CellTarget[] = [];
  previous?.place(1, left);
  const faded = left.map((cell) => ({ ...cell, colour: [...cell.colour] as CellTarget['colour'], alpha: 0 }));
  return {
    label: `${faded.length ? 'The squares fade, and the lead block flies' : 'The lead block flies'} home to the eyebrow where the story began`,
    side: 'right',
    backdrop: 'stars',
    cells: previous?.cells ?? { count: 0, perCell: 1 },
    place: (_action, out) => {
      out.length = faded.length;
      faded.forEach((cell, index) => {
        out[index] = Object.assign(out[index] ?? { ...cell }, cell);
      });
    },
    lead: besideEyebrow,
    scene: 'finale',
  };
};
