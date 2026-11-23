export const rebasedNamed = (year: string | undefined): string =>
  year === undefined ? 'GitLab Rebased' : `GitLab Rebased ${year}`;

export const missing = (year: string | undefined, holdsYears: boolean): string =>
  year === undefined && holdsYears ? 'such page' : rebasedNamed(year);
