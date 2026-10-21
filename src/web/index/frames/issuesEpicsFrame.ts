import type { FrameBlocks } from '../blockLayer';
import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

interface IssuesEpicsFigures {
  totalIssues: number;
  totalEpics: number;
  epics: boolean;
}

interface IssuesEpicsFrameCopy {
  issues: string;
  epics: string | null;
}

export const issuesEpicsFrameCopy = ({ totalIssues, totalEpics, epics }: IssuesEpicsFigures): IssuesEpicsFrameCopy => ({
  issues: plural(totalIssues, 'issue'),
  epics: epics ? `and ${formatFigure(totalEpics)} ${plural(totalEpics, 'epic')}` : null,
});

export const issuesEpicsBlocks = ({ totalIssues }: { totalIssues: number }): FrameBlocks => ({
  value: totalIssues,
  label: gridLabel(`${formatFigure(totalIssues)} ${plural(totalIssues, 'issue')}`),
});
