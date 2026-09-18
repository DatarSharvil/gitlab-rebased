import { join } from 'node:path';
import { basename, dirname } from 'node:path/posix';
import { ROOT, type SourceFile, sourcesOf, views } from '~/rules/tree';
import type { PublishedFile } from '../published_data';
import { capturedRequests } from '../reference/run';
import { consumption, fieldsOf } from './consumers';
import { type CostClass, fetchingOf, sourceOf } from './fetching';
import { fieldKey, fileOf, publishedRecords } from './published_fields';

// Under `doc/` rather than beside the code: a contributor reads it before writing anything.
export const MAP_FILE = join(ROOT, 'doc', 'DataInterfaceMap.md');

const PAGES = 'src/web/pages';

export interface FieldRow {
  readonly collection: string;
  readonly field: string;
  /** Public first. */
  readonly buckets: readonly ('public' | 'private')[];
  readonly fetched: string;
  readonly cost: CostClass;
  /** The projections that carry it to a page, or the processor that takes it back off the run. */
  readonly takenBy: readonly string[];
  readonly islands: readonly string[];
}

export interface FileRows {
  readonly file: PublishedFile;
  /** What the processor that writes this file spent in the reference run. */
  readonly requests: number;
  readonly rows: readonly FieldRow[];
}

export interface IslandRow {
  readonly island: string;
  /** Which page of the site it is on, a view being named for the page it is the body of. */
  readonly page: string;
  readonly hydrated: boolean;
  readonly takenBy: readonly string[];
  readonly files: readonly PublishedFile[];
  readonly fields: number;
  readonly requests: number;
}

export interface InterfaceMap {
  readonly files: readonly FileRows[];
  readonly islands: readonly IslandRow[];
  /** Every request the reference run made, which is less than the islands come to: they share files. */
  readonly total: number;
  readonly unread: readonly string[];
  /** A field a projection named which no record carries. */
  readonly phantom: readonly string[];
  readonly projections: readonly string[];
  /** Every way the walk lost sight of published data a page has in its hands. */
  readonly unfollowed: readonly string[];
}

/**
 * Where the published data is read and where each island's props are decided: the routes read it,
 * and the view each renders is what hands it on. Both are walked, so nothing a page does with a
 * report is outside the account — and a view handed one is followed rather than credited with
 * every field in it.
 */
export const wiring = (): SourceFile[] => [
  ...sourcesOf('pages').filter(({ name }) => name.endsWith('.astro')),
  ...views(),
];

/** Which page of the site a file is: a view sits in the directory named for the page it is the body of. */
const pageOf = (file: string): string =>
  file.startsWith(`${PAGES}/`) ? basename(file, '.astro') : basename(dirname(file));

export const interfaceMap = async (): Promise<InterfaceMap> => {
  const { islands, phantom, projections, unfollowed } = await consumption(wiring());
  // Per file, the grain the census counts at: no finer reading of it would be a measurement.
  const census = await capturedRequests();

  const takenTo = new Map<string, Set<string>>();
  const shownBy = new Map<string, Set<string>>();
  const credit = (index: Map<string, Set<string>>, key: string, name: string): void => {
    const found = index.get(key) ?? new Set<string>();
    found.add(name);
    index.set(key, found);
  };
  for (const island of islands) {
    for (const { projection, fields } of island.handed) {
      for (const field of fields) {
        // `handed whole` is not a gap in the map: nothing selected those fields, so the island has all of them.
        credit(takenTo, field, projection ?? 'handed whole');
        credit(shownBy, field, island.island);
      }
    }
  }

  const unread: string[] = [];
  const published = publishedRecords();
  const files = [...new Set(published.map(({ file }) => file))].map((file) => {
    // Keyed per collection, not per bucket: a family's two buckets differ only in carrying the field.
    const rows = new Map<string, FieldRow>();

    for (const records of published.filter((candidate) => candidate.file === file)) {
      for (const field of records.fields) {
        const key = fieldKey(file, records.collection, field);
        const seen = rows.get(key);

        if (seen) {
          rows.set(key, { ...seen, buckets: [...seen.buckets, ...(records.bucket ? [records.bucket] : [])] });
          continue;
        }

        const source = sourceOf(file, records.collection, field);
        const readBack = fetchingOf(file, records.collection)?.readBack?.[field];
        const shown = [...(shownBy.get(key) ?? [])].sort();

        if (shown.length === 0 && readBack === undefined) unread.push(key);

        rows.set(key, {
          collection: records.collection,
          field,
          buckets: records.bucket ? [records.bucket] : [],
          fetched: source?.fetched ?? '',
          cost: source?.cost ?? 'free',
          takenBy: readBack === undefined ? [...(takenTo.get(key) ?? [])].sort() : [`read back by \`${readBack}\``],
          islands: shown,
        });
      }
    }

    return { file, requests: census.byProcessor[file] ?? 0, rows: [...rows.values()] };
  });

  return {
    files,
    islands: islands.map((island) => {
      const fields = fieldsOf(island);
      const read = [...new Set(fields.map(fileOf))].sort();

      return {
        island: island.island,
        page: pageOf(island.page),
        hydrated: island.hydrated,
        takenBy: [...new Set(island.handed.map(({ projection }) => projection ?? 'handed whole'))],
        files: read,
        fields: fields.length,
        requests: read.reduce((sum, file) => sum + (census.byProcessor[file] ?? 0), 0),
      };
    }),
    total: census.total,
    unread: unread.sort(),
    phantom,
    projections: [...projections].sort(),
    unfollowed,
  };
};
