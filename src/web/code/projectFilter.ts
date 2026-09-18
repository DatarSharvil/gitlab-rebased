export interface ProjectPathRecord {
  projectFullPath: string;
}

export const projectPaths = (...families: ProjectPathRecord[][]): string[] =>
  [...new Set(families.flat().map((record) => record.projectFullPath))].filter(Boolean).sort();

export const projectFilterOptions = (...families: ProjectPathRecord[][]): string[] =>
  ['all', ...projectPaths(...families)].sort();

export const inProject = <Record extends ProjectPathRecord>(records: Record[], selected: string): Record[] =>
  selected === 'all' ? records : records.filter((record) => record.projectFullPath === selected);
