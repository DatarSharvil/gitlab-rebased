import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, type SourceFile } from '~/rules/tree';
import type { PublishedData, PublishedFile } from '../published_data';
import { type Bound, readPage } from './pages';
import { fieldKey, publishedRecords } from './published_fields';

export interface Handover {
  /** The projection that selected them, or nothing where the page handed a file over whole. */
  readonly projection?: string;
  /** Keyed by `fieldKey`. */
  readonly fields: readonly string[];
}

// Props kept apart, not summed: crediting a field to every projection would show capabilities selected by fourteen.
export interface IslandFields {
  readonly island: string;
  readonly page: string;
  /** An island publishes its props; a component Astro renders on the server publishes what it draws. */
  readonly hydrated: boolean;
  readonly handed: readonly Handover[];
}

export const fieldsOf = (island: IslandFields): string[] => [...new Set(island.handed.flatMap(({ fields }) => fields))];

export interface Consumption {
  /** Every component handed published data: the islands, and the chrome drawn around them. */
  readonly islands: readonly IslandFields[];
  /** A projection named it, no record carries it: `fields()` skips a missing key, so it fails silently. */
  readonly phantom: readonly string[];
  /** So a projection no page reaches can be told from one with no fields. */
  readonly projections: readonly string[];
  /** A hole in the account is worse than none: it reads as a field nothing renders. */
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

  // `in`, not a property read: `fields()` tests before it takes, so a missing key leaves a trace only here.
  return new Proxy(record, {
    has: (target, key) => {
      if (typeof key === 'string') register.add(key);
      return key in target;
    },
  });
};

export interface MarkerCorpus {
  /** Every field carries its own name as its value. */
  readonly corpus: PublishedData;
  /** Keyed by `file.collection`. */
  readonly asked: ReadonlyMap<string, Set<string>>;
}

// Markers rather than scraping a projection module: it survives spellings a scraper cannot follow.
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

// The walk runs from the pages and the views: a projection module names no island, and an island
// names neither.
export const consumption = async (pages: readonly SourceFile[]): Promise<Consumption> => {
  const { corpus, asked } = markerCorpus();
  const islands: IslandFields[] = [];
  const unfollowed: string[] = [];
  const projections = new Set<string>();
  const walked = new Set(pages.map(({ name }) => name));

  const resolve = async (bound: Bound, path: readonly string[]): Promise<unknown> =>
    'path' in bound
      ? valueAt(corpus, [...bound.path, ...path])
      : valueAt(await (await projectionAt(bound.module, bound.projection))(corpus), path);

  for (const { name, source } of pages) {
    const { bindings, components } = readPage(name, source);
    const reached = new Set<string>();

    for (const { component, module, hydrated, handed, unfollowed: unread } of components) {
      for (const reason of unread) {
        unfollowed.push(`${name} → ${component}: ${reason}`);
      }
      for (const { binding } of handed) reached.add(binding);

      if (handed.length === 0) continue;
      // A view the walk reads for itself, where its own props are the bindings. Credited here as
      // well, it would be named beside every island it renders, on every field there is.
      if (module !== undefined && walked.has(module)) continue;

      const props: Handover[] = [];
      for (const { binding, path } of handed) {
        const bound = bindings.get(binding) as Bound;
        const fields = [...carried(await resolve(bound, path))];

        if ('projection' in bound) projections.add(bound.projection);
        props.push('projection' in bound ? { projection: bound.projection, fields } : { fields });
      }

      islands.push({ island: component, page: name, hydrated, handed: props });
    }

    // The reader is taken apart rather than handed on, so it is the one binding nothing is expected to reach.
    for (const [binding, bound] of bindings) {
      const isReader = 'path' in bound && bound.path.length === 0;

      if (!isReader && !reached.has(binding)) {
        unfollowed.push(`${name}: ${binding} is bound to published data and reaches no island`);
      }
    }
  }

  const published = new Set(publishedRecords().flatMap((bucket) => bucket.fields.map((field) => fieldKey(bucket.file, bucket.collection, field)))); // prettier-ignore
  const phantom = [...asked]
    .flatMap(([collection, keys]) => [...keys].map((key) => `${collection}.${key}`))
    .filter((key) => !published.has(key))
    .sort();

  return { islands, phantom, projections: [...projections], unfollowed };
};
