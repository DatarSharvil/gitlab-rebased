import { formatFigure } from './frameFigure';

interface LinesOfCodeCopy {
  added: string;
  deleted: string;
  net: string;
  visualisationLabel: string;
}

const noun = (count: number, singular: string, plural: string): string => (Math.abs(count) === 1 ? singular : plural);

export const linesOfCodeCopy = (added: number, deleted: number): LinesOfCodeCopy => {
  const net = added - deleted;
  const addedNoun = noun(added, 'line added', 'lines added');
  return {
    added: addedNoun,
    deleted: `${formatFigure(deleted)} ${noun(deleted, 'line deleted', 'lines deleted')}`,
    net: `Net impact: ${formatFigure(net)} ${noun(net, 'line', 'lines')}`,
    visualisationLabel: `A grid lit in proportion to ${formatFigure(added)} ${addedNoun}`,
  };
};

export const WITHHELD_VISUALISATION = 'An unlit grid: this report does not count lines added';
