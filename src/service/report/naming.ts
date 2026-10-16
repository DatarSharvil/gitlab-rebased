export const rebasedNamed = (year: string | undefined): string =>
  year === undefined ? 'GitLab Rebased' : `GitLab Rebased ${year}`;
