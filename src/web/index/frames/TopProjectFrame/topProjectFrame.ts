import { NOT_AVAILABLE } from '../../storyFigures';

export const topProjectFrameCopy = (project: string) => {
  const led = project !== NOT_AVAILABLE;
  return {
    lead: led ? 'Your #1 project was' : 'No project led your year',
    project: led ? project : null,
  };
};
