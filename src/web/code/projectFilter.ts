/** The project filter every island on the code page carries: what it offers, and what it leaves. */

/** The project a record is filtered by. A private record has no path, so this is itemised. */
export interface ProjectPathRecord {
  projectFullPath: string;
}

/** Every project these records name, once each and sorted. A record naming none adds nothing. */
export const projectPaths = (...families: ProjectPathRecord[][]): string[] =>
  [...new Set(families.flat().map((record) => record.projectFullPath))].filter(Boolean).sort();

/**
 * The same list for the islands whose dropdown carries `all` as an option of its own, sorted among
 * the paths rather than ahead of them, because that is where the reader has always found it.
 */
export const projectFilterOptions = (...families: ProjectPathRecord[][]): string[] =>
  ['all', ...projectPaths(...families)].sort();

/** The records the filter leaves, which is every one of them until a project is selected. */
export const inProject = <Record extends ProjectPathRecord>(records: Record[], selected: string): Record[] =>
  selected === 'all' ? records : records.filter((record) => record.projectFullPath === selected);
