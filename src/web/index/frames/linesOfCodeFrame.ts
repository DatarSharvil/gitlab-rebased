import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

interface LinesOfCodeCopy {
  added: string;
  deleted: string;
  net: string;
  visualisationLabel: string;
}

export const linesOfCodeCopy = (added: number, deleted: number): LinesOfCodeCopy => {
  const net = added - deleted;
  const addedNoun = plural(added, 'line added', 'lines added');
  return {
    added: addedNoun,
    deleted: `${formatFigure(deleted)} ${plural(deleted, 'line deleted', 'lines deleted')}`,
    net: `Net impact: ${formatFigure(net)} ${plural(net, 'line')}`,
    visualisationLabel: gridLabel(`${formatFigure(added)} ${addedNoun}`),
  };
};
