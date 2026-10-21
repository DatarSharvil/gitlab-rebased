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

const noun = (count: number, singular: string): string => (count === 1 ? singular : `${singular}s`);

export const issuesEpicsFrameCopy = ({ totalIssues, totalEpics, epics }: IssuesEpicsFigures): IssuesEpicsFrameCopy => ({
  issues: noun(totalIssues, 'issue'),
  epics: epics ? `and ${formatFigure(totalEpics)} ${noun(totalEpics, 'epic')}` : null,
  visualisationLabel: `A grid lit in proportion to ${formatFigure(totalIssues)} ${noun(totalIssues, 'issue')}`,
});
