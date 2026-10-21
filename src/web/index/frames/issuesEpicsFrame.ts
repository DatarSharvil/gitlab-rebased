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
  visualisationLabel: string;
}

export const issuesEpicsFrameCopy = ({ totalIssues, totalEpics, epics }: IssuesEpicsFigures): IssuesEpicsFrameCopy => ({
  issues: plural(totalIssues, 'issue'),
  epics: epics ? `and ${formatFigure(totalEpics)} ${plural(totalEpics, 'epic')}` : null,
  visualisationLabel: gridLabel(`${formatFigure(totalIssues)} ${plural(totalIssues, 'issue')}`),
});
