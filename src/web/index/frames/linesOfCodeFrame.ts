import type { RunCapabilities } from '~/shared/capabilities';
import type { FrameBlocks } from '../blockLayer';
import { gridLabel, plural, withheldGridLabel } from './frameCopy';
import { formatFigure } from './frameFigure';

interface LinesOfCodeCopy {
  added: string;
  deleted: string;
  net: string;
}

export const linesOfCodeCopy = (added: number, deleted: number): LinesOfCodeCopy => {
  const net = added - deleted;
  const addedNoun = plural(added, 'line added', 'lines added');
  return {
    added: addedNoun,
    deleted: `${formatFigure(deleted)} ${plural(deleted, 'line deleted', 'lines deleted')}`,
    net: `Net impact: ${formatFigure(net)} ${plural(net, 'line')}`,
  };
};

export const linesOfCodeBlocks = ({
  totalLinesAdded,
  capabilities,
}: {
  totalLinesAdded: number;
  capabilities: Pick<RunCapabilities, 'diffStats'>;
}): FrameBlocks =>
  capabilities.diffStats
    ? {
        value: totalLinesAdded,
        label: gridLabel(`${formatFigure(totalLinesAdded)} ${plural(totalLinesAdded, 'line added', 'lines added')}`),
      }
    : { value: 0, label: withheldGridLabel('diffStats') };
