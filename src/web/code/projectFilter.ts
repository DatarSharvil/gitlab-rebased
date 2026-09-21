export interface ProjectPathRecord {
  projectFullPath: string;
}

/** What a project filter reads as no filter at all. */
export const EVERY_PROJECT = 'all';

export const projectPaths = (...families: ProjectPathRecord[][]): string[] =>
  [...new Set(families.flat().map((record) => record.projectFullPath))].filter(Boolean).sort();

export const projectFilterOptions = (...families: ProjectPathRecord[][]): string[] =>
  [EVERY_PROJECT, ...projectPaths(...families)].sort();

export const inProject = <Record extends ProjectPathRecord>(records: Record[], selected: string): Record[] =>
  selected === EVERY_PROJECT ? records : records.filter((record) => record.projectFullPath === selected);
