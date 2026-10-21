import { counted, plural } from './frameCopy';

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
