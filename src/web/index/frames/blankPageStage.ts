import { WHITE } from '../palette';
import type { CellTarget, FrameStage, StageCells } from '../stage';
import { placeAll } from '../stageLayouts';

const KEY_Y = 4;

const unseen = (): CellTarget => ({ x: 0, y: 0, scale: 0, alpha: 0, colour: [...WHITE] });

export const blankPageStage = (cells: StageCells): FrameStage => {
  const merged = cells.count > 0;
  return {
    label: merged
      ? 'A single square of light at the centre: your first merge request of the year'
      : 'A single square of light at the centre, waiting for your first merge request',
    side: 'right',
    backdrop: 'stars',
    cells,
    place: placeAll(Array.from({ length: cells.count }, unseen)),
    lead: 0,
    scene: 'alone',
    key: {
      y: KEY_Y,
      lines: [
        {
          text: merged ? 'this square is your first merge request' : 'this square is you, before your first merge',
          swatch: { colour: WHITE, shape: 'square' },
        },
      ],
    },
  };
};
