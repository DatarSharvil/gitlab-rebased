import { MUTED_INK, WHITE } from '../palette';
import { type CellTarget, type FrameStage, type StageCells, type StageMark, smoother } from '../stage';
import { placeAll } from '../stageLayouts';

const KEY_Y = 4;
const GATE = { size: 5, y: -1 } as const;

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
    scenery: ({ arrive }): StageMark[] => [
      { kind: 'sprite', sprite: 'gate', x: 0, y: GATE.y, size: GATE.size, colour: MUTED_INK, alpha: smoother(arrive) },
    ],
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
