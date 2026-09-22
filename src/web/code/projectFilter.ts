import { projectLabels } from '../components/utils';

export interface ProjectPathRecord {
  projectFullPath: string;
}

export interface ProjectFilterOption {
  value: string;
  label: string;
}

/** What a project filter reads as no filter at all. */
export const EVERY_PROJECT = 'all';

const projectPaths = (...families: ProjectPathRecord[][]): string[] =>
  [...new Set(families.flat().map((record) => record.projectFullPath))].filter(Boolean).sort();

export const projectFilterOptions = (...families: ProjectPathRecord[][]): ProjectFilterOption[] => [
  { value: EVERY_PROJECT, label: 'All Projects' },
  ...[...projectLabels(projectPaths(...families))].map(([value, label]) => ({ value, label })),
];

export const inProject = <Record extends ProjectPathRecord>(records: Record[], selected: string): Record[] =>
  selected === EVERY_PROJECT ? records : records.filter((record) => record.projectFullPath === selected);
