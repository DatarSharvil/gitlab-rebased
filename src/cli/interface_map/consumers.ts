import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, type SourceFile, sourcesOf } from '~/rules/tree';
import type { PublishedData, PublishedFile } from '../published_data';
import { type Bound, type ModuleSources, readPage } from './pages';
import { fieldKey, publishedRecords } from './published_fields';

interface Handover {
  readonly projection?: string;
  readonly fields: readonly string[];
}

export interface IslandFields {
  readonly island: string;
  readonly page: string;
  readonly hydrated: boolean;
  readonly handed: readonly Handover[];
}

export const fieldsOf = (island: IslandFields): string[] => [...new Set(island.handed.flatMap(({ fields }) => fields))];

export interface Consumption {
  readonly islands: readonly IslandFields[];
  readonly phantom: readonly string[];
  readonly projections: readonly string[];
  readonly unfollowed: readonly string[];
}

const marked = (
  file: PublishedFile,
  collection: string,
  fields: readonly string[],
  asked: Map<string, Set<string>>,
): object => {
  const record = Object.fromEntries(fields.map((field) => [field, fieldKey(file, collection, field)]));
  const register = asked.get(`${file}.${collection}`) ?? new Set<string>();
  asked.set(`${file}.${collection}`, register);

  return new Proxy(record, {
    has: (target, key) => {
      if (typeof key === 'string') register.add(key);
      return key in target;
    },
  });
};

export interface MarkerCorpus {
  readonly corpus: PublishedData;
  readonly asked: ReadonlyMap<string, Set<string>>;
}

export const markerCorpus = (): MarkerCorpus => {
  const asked = new Map<string, Set<string>>();
  const corpus: Record<string, unknown> = {};

  for (const bucket of publishedRecords()) {
    const record = marked(bucket.file, bucket.collection, bucket.fields, asked);

    if (bucket.key === undefined) {
      corpus[bucket.file] = record;
    } else {
      const file = (corpus[bucket.file] ?? {}) as Record<string, unknown[]>;
      file[bucket.key] = [...(file[bucket.key] ?? []), record];
      corpus[bucket.file] = file;
    }
  }

  return { corpus: corpus as PublishedData, asked };
};

export const carried = (value: unknown, found = new Set<string>()): Set<string> => {
  if (typeof value === 'string') {
    found.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) carried(item, found);
  } else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value)) carried(item, found);
  }
  return found;
};

type Projection = (data: PublishedData) => unknown;

const projectionAt = async (module: string, name: string): Promise<Projection> => {
  const loaded = (await import(pathToFileURL(join(ROOT, `${module}.ts`)).href)) as Record<string, Projection>;
  const projection = loaded[name];

  if (typeof projection !== 'function') {
    throw new Error(`${module} exports no projection named ${name}`);
  }
  return projection;
};

const valueAt = (value: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((reached, key) => (reached as Record<string, unknown>)?.[key], value);

type Followed = { readonly bound: Exclude<Bound, { entries: unknown }>; readonly path: readonly string[] };

const throughPageData = (bound: Bound, path: readonly string[]): Followed | undefined => {
  if (!('entries' in bound)) return { bound, path };
  const [entry, ...rest] = path;
  const held = entry === undefined ? undefined : bound.entries.get(entry);

  return held && throughPageData(held, rest);
};

const compiledSources: ModuleSources = (module) =>
  sourcesOf('compiled').find(({ name }) => name === `${module}.ts`)?.source;

export const consumption = async (pages: readonly SourceFile[]): Promise<Consumption> => {
  const { corpus, asked } = markerCorpus();
  const islands: IslandFields[] = [];
  const unfollowed: string[] = [];
  const projections = new Set<string>();
  const walked = new Set(pages.map(({ name }) => name));

  const resolve = async ({ bound, path }: Followed): Promise<unknown> =>
    'path' in bound
      ? valueAt(corpus, [...bound.path, ...path])
      : valueAt(await (await projectionAt(bound.module, bound.projection))(corpus), path);

  for (const { name, source } of pages) {
    const { bindings, components } = readPage(name, source, compiledSources);
    const reached = new Set<string>();

    for (const { component, module, hydrated, handed, unfollowed: unread } of components) {
      for (const reason of unread) {
        unfollowed.push(`${name} → ${component}: ${reason}`);
      }
      for (const { binding } of handed) reached.add(binding);

      if (handed.length === 0) continue;
      if (module !== undefined && walked.has(module)) continue;

      const props: Handover[] = [];
      for (const { binding, path } of handed) {
        const followed = throughPageData(bindings.get(binding) as Bound, path);

        if (followed === undefined) {
          unfollowed.push(`${name} → ${component}: \`${[binding, ...path].join('.')}\` is no entry of its page data`);
          continue;
        }
        const { bound } = followed;
        const fields = [...carried(await resolve(followed))];

        if ('projection' in bound) projections.add(bound.projection);
        props.push('projection' in bound ? { projection: bound.projection, fields } : { fields });
      }

      islands.push({ island: component, page: name, hydrated, handed: props });
    }

    for (const [binding, bound] of bindings) {
      const isReader = 'path' in bound && bound.path.length === 0;

      if (!isReader && !reached.has(binding)) {
        unfollowed.push(`${name}: ${binding} is bound to published data and reaches no island`);
      }
    }
  }

  const published = new Set(
    publishedRecords().flatMap((bucket) =>
      bucket.fields.map((field) => fieldKey(bucket.file, bucket.collection, field)),
    ),
  );
  const phantom = [...asked]
    .flatMap(([collection, keys]) => [...keys].map((key) => `${collection}.${key}`))
    .filter((key) => !published.has(key))
    .sort();

  return { islands, phantom, projections: [...projections], unfollowed };
};
