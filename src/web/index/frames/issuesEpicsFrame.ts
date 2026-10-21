import { counted, plural } from './frameCopy';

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
  epics: epics ? `and ${counted(totalEpics, 'epic')}` : null,
});
