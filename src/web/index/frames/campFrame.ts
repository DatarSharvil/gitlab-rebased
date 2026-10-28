import type { StoryFigures } from '../storyFigures';
import { type FrameCopyText, plural } from './frameCopy';

type Camp = Pick<StoryFigures, 'projectMerges' | 'totalMergedMRs'>;

export const PRIVATE_PROJECT = 'a private project';

export const campName = (name: string | null | undefined): string => name ?? PRIVATE_PROJECT;

export const campCopy = ({ projectMerges, totalMergedMRs: all }: Camp): FrameCopyText => {
  const top = projectMerges[0];
  if (!top || all <= 0) {
    return {
      headline: ['Your first camp is ', { figure: 'ahead', key: true }, '.'],
      body: [['Your first merged change will pitch it.']],
    };
  }
  const name = { figure: campName(top.name), key: true };
  const here = top.merged;
  if (all < 10) {
    return {
      headline: ['You pitched your first camp in ', name, '.'],
      body: [[{ figure: all }, ` ${plural(all, 'change')} so far, and the road is just starting.`]],
    };
  }
  if (here >= all)
    return {
      headline: ['You made camp in ', name, '.'],
      body: [['All ', { figure: all }, ' of your changes happened here.']],
    };
  const share = here / all;
  if (share >= 0.5) {
    return {
      headline: ['You made camp in ', name, '.'],
      body: [[{ figure: here }, ' of your ', { figure: all }, ' changes happened here.']],
    };
  }
  if (share < 0.2 && all >= 30) {
    return { headline: ['Your busiest camp was ', name, '.'], body: [[{ figure: here }, ' changes happened here.']] };
  }
  return {
    headline: ['You made camp in ', name, '.'],
    body: [['Your busiest spot: ', { figure: here }, ' changes happened here.']],
  };
};
