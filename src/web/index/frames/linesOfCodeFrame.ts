import type { RunCapabilities } from '~/shared/capabilities';
import type { FrameBlocks } from '../blockLayer';
import { counted, gridLabel, plural, withheldGridLabel } from './frameCopy';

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
    deleted: `${counted(deleted, 'line')} deleted`,
    net: `Net impact: ${counted(net, 'line')}`,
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
        label: gridLabel(`${counted(totalLinesAdded, 'line')} added`),
      }
    : { value: 0, label: withheldGridLabel('diffStats') };
