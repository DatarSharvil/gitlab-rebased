import type { FrameBlocks } from '../blockLayer';
import { counted, gridLabel, plural } from './frameCopy';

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

export const issuesEpicsBlocks = ({ totalIssues }: { totalIssues: number }): FrameBlocks => ({
  value: totalIssues,
  label: gridLabel(counted(totalIssues, 'issue')),
});
