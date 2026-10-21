import { clampProgress, shownProgress } from './frames/frameProgress';

export interface FrameBlocks {
  value: number;
  label: string;
}

export interface Square {
  x: number;
  y: number;
  size: number;
}

export interface Block extends Square {
  colour: string;
  lit: number;
  opacity: number;
}

export interface BlockScene {
  blocks: readonly Block[];
  label: string;
}

export const NO_BLOCKS: BlockScene = { blocks: [], label: '' };

export const BLOCK_SIDE = 20;

export const BLOCK_COUNT = BLOCK_SIDE * BLOCK_SIDE;

export const BLOCK_FILL = 0.7;

export const UNLIT_COLOUR = '--gl-border-color-strong';

const FULL_SHAPE = 1_000_000;

const shapeOf = (value: number): number => {
  if (value === 0) return 0;
  const share = Math.log10(1 + Math.abs(value)) / Math.log10(1 + FULL_SHAPE);
  return Math.min(Math.max(Math.floor(BLOCK_COUNT * share), 1), BLOCK_COUNT);
};

export const litBlocks = (value: number, progress: number): number =>
  Math.round(shapeOf(value) * clampProgress(progress));

export const blockColour = (index: number): string =>
  index % 2 === 1 ? '--gl-color-brand-orange-01p' : '--gl-color-brand-purple-01p';

interface ShapeOf {
  value: number;
  index: number;
  progress: number;
  square: Square;
}

export const blockShape = ({ value, index, progress, square }: ShapeOf, out: Block[] = []): Block[] => {
  const cell = square.size / BLOCK_SIDE;
  const size = cell * BLOCK_FILL;
  const inset = (cell - size) / 2;
  const lit = litBlocks(value, progress);
  const colour = blockColour(index);
  out.length = BLOCK_COUNT;
  for (let block = 0; block < BLOCK_COUNT; block++) {
    const shaped = out[block] ?? { x: 0, y: 0, size: 0, colour: '', lit: 0, opacity: 0 };
    out[block] = shaped;
    shaped.x = square.x + (block % BLOCK_SIDE) * cell + inset;
    shaped.y = square.y + Math.floor(block / BLOCK_SIDE) * cell + inset;
    shaped.size = size;
    shaped.colour = colour;
    shaped.lit = block < lit ? 1 : 0;
    shaped.opacity = 1;
  }
  return out;
};

interface HeldFrame {
  blocks: FrameBlocks;
  index: number;
  progress: number;
  reduced: boolean;
  square: Square;
}

// A frame's blocks as they stand at its progress, as ScrollStory cuts to them and Storybook holds them.
export const sceneIn = ({ blocks, index, progress, reduced, square }: HeldFrame, out?: Block[]): BlockScene => ({
  label: blocks.label,
  blocks: blockShape({ value: blocks.value, index, progress: shownProgress(progress, reduced), square }, out),
});

type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

export const squareIn = (cell: Box, layer: Pick<Box, 'left' | 'top'>): Square => {
  const size = Math.min(cell.width, cell.height);
  return {
    x: cell.left - layer.left + (cell.width - size) / 2,
    y: cell.top - layer.top + (cell.height - size) / 2,
    size,
  };
};
