import { cellKey, type FrameStage, type StageCells } from '../stage';
import { besideEyebrow } from './coverStage';

export const cardKey = (cells: StageCells, ringShown: boolean): string[] =>
  cells.count
    ? [
        cellKey(cells),
        ...(ringShown
          ? ['in the ring, a square is a month you mostly shipped, an x one you mostly reviewed, a dot a quiet one']
          : []),
      ]
    : [];

export const yourCardStage = (previous: FrameStage | undefined): FrameStage => ({
  label: '',
  side: 'right',
  cells: previous?.cells ?? { count: 0, perCell: 1 },
  place: (_action, out) => {
    out.length = 0;
  },
  lead: besideEyebrow,
  scene: 'cleared',
});
