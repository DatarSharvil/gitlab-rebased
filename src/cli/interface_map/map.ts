import { join } from 'node:path';
import { basename, dirname } from 'node:path/posix';
import { ROOT, type SourceFile, sourcesOf, views } from '~/rules/tree';
import type { PublishedFile } from '../published_data';
import { capturedRequests, type RequestCounts } from '../reference/run';
import { consumption, fieldsOf } from './consumers';
import { type CostClass, fetchingOf, sourceOf } from './fetching';
import { fieldKey, fileOf, publishedRecords } from './published_fields';

export const MAP_FILE = join(ROOT, 'doc', 'generated', 'DataInterfaceMap.md');

export const MAP_JSON_FILE = join(ROOT, 'doc', 'generated', 'DataInterfaceMap.json');

const PAGES = 'src/web/pages';

export interface FieldRow {
  readonly collection: string;
  readonly field: string;
  readonly buckets: readonly ('public' | 'private')[];
  readonly fetched: string;
  readonly cost: CostClass;
  readonly takenBy: readonly string[];
  readonly islands: readonly string[];
  readonly readOn: readonly { readonly island: string; readonly page: string }[];
}

export interface FileRows {
  readonly file: PublishedFile;
  readonly requests: number;
  readonly rows: readonly FieldRow[];
}

interface IslandRow {
  readonly island: string;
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
  readonly total: number;
  readonly unread: readonly string[];
  readonly phantom: readonly string[];
  readonly projections: readonly string[];
  readonly unfollowed: readonly string[];
}

export const wiring = (): SourceFile[] => [
  ...sourcesOf('pages').filter(({ name }) => name.endsWith('.astro')),
  ...views(),
];

const pageOf = (file: string): string =>
  file.startsWith(`${PAGES}/`) ? basename(file, '.astro') : basename(dirname(file));

const processorRequests = (census: RequestCounts, processor: string): number =>
  Object.values(census.byProcessor[processor] ?? {}).reduce((total, requests) => total + requests, 0);

const SPENT_FOR: Readonly<Record<string, readonly string[]>> = {
  run_capabilities: ['probed_capabilities', 'run_capabilities'],
};

const fileRequests = (census: RequestCounts, file: string): number =>
  (SPENT_FOR[file] ?? [file]).reduce((total, processor) => total + processorRequests(census, processor), 0);

export const interfaceMap = async (): Promise<InterfaceMap> => {
  const { islands, phantom, projections, unfollowed } = await consumption(wiring());
  const census = await capturedRequests();

  const takenTo = new Map<string, Set<string>>();
  const shownBy = new Map<string, Set<string>>();
  const shownOn = new Map<string, Set<string>>();
  const credit = (index: Map<string, Set<string>>, key: string, name: string): void => {
    const found = index.get(key) ?? new Set<string>();
    found.add(name);
    index.set(key, found);
  };
  for (const island of islands) {
    for (const { projection, fields } of island.handed) {
      for (const field of fields) {
        credit(takenTo, field, projection ?? 'handed whole');
        credit(shownBy, field, island.island);
        credit(shownOn, field, `${island.island} ${pageOf(island.page)}`);
      }
    }
  }

  const unread: string[] = [];
  const published = publishedRecords();
  const files = [...new Set(published.map(({ file }) => file))].map((file) => {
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
          readOn: [...(shownOn.get(key) ?? [])].sort().map((pair) => {
            const [island, page] = pair.split(' ');
            return { island, page };
          }),
        });
      }
    }

    return { file, requests: fileRequests(census, file), rows: [...rows.values()] };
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
        requests: read.reduce((sum, file) => sum + fileRequests(census, file), 0),
      };
    }),
    total: census.total,
    unread: unread.sort(),
    phantom,
    projections: [...projections].sort(),
    unfollowed,
  };
};
