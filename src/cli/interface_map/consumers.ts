import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, type SourceFile } from '~/rules/tree';
import type { PublishedData, PublishedFile } from '../published_data';
import { type Bound, readPage } from './pages';
import { fieldKey, publishedRecords } from './published_fields';

/** One prop of an island, and the published fields that reach the page through it. */
export interface Handover {
  /** The projection that selected them, or nothing where the page handed a file over whole. */
  readonly projection?: string;
  /** Every published field the prop carries, by `fieldKey`. */
  readonly fields: readonly string[];
}

/**
 * What one island on one page is handed, prop by prop. Kept apart rather than summed, because an
 * island handed a projection and a file whole is handed each field by one of them: a field credited
 * to every projection its island received would make the capabilities look selected by fourteen.
 */
export interface IslandFields {
  readonly island: string;
  readonly page: string;
  readonly handed: readonly Handover[];
}

/** Every published field an island is handed, however many props carry it. */
export const fieldsOf = (island: IslandFields): string[] => [...new Set(island.handed.flatMap(({ fields }) => fields))];

export interface Consumption {
  readonly islands: readonly IslandFields[];
  /**
   * A field name a projection asked a record for which that record does not carry. `fields()` skips
   * a key the record lacks, so a projection naming a field that no longer exists produces a narrower
   * page rather than an error — this is where that shows.
   */
  readonly phantom: readonly string[];
  /** Every projection a page called, so a projection that no page reaches can be told from one with no fields. */
  readonly projections: readonly string[];
  /**
   * Every way the walk lost sight of published data a page has in its hands: a prop spelled so this
   * could not follow it, a binding that reached no island, and a component handed published data
   * that Astro renders on the server, which could hand it on to an island from there.
   *
   * The map is an account of what reaches each island, so an account with a hole in it is worse
   * than none: it reads as a field nothing renders. Each of these is that hole, named.
   */
  readonly unfollowed: readonly string[];
}

/** A record of the marker corpus, and the register of every key anything asked it for. */
const marked = (
  file: PublishedFile,
  collection: string,
  fields: readonly string[],
  asked: Map<string, Set<string>>,
): object => {
  const record = Object.fromEntries(fields.map((field) => [field, fieldKey(file, collection, field)]));
  const register = asked.get(`${file}.${collection}`) ?? new Set<string>();
  asked.set(`${file}.${collection}`, register);

  // `in`, not a property read: `fields()` tests before it takes, so a key no record has is asked
  // for here and nowhere else. A projection naming one would otherwise leave no trace at all.
  return new Proxy(record, {
    has: (target, key) => {
      if (typeof key === 'string') register.add(key);
      return key in target;
    },
  });
};

export interface MarkerCorpus {
  /** Published data in the shape a projection expects, every field carrying its own name as its value. */
  readonly corpus: PublishedData;
  /** Every key asked of each collection's records, keyed by file and collection. */
  readonly asked: ReadonlyMap<string, Set<string>>;
}

/**
 * The published data with every field's value replaced by the name of that field.
 *
 * A projection's job is to select, so whatever a marker reaches has been selected: running the
 * projections a page calls and reading the markers back out of the result is what a page publishes,
 * exactly, without anything having to parse a field list out of a projection module. It survives
 * the spellings a scraper does not — a shared `as const` tuple spread into a variadic call, a
 * reading's two key lists, a helper shared between three families.
 */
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

/**
 * Every string in a value, however deeply a projection nested it. Over the marker corpus that is
 * every published field the value carries, every value in it being the name of the field it is.
 */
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

/**
 * What every island is handed, and what no projection could have meant.
 *
 * The pages are where a projection and an island meet: a projection module names no island, and an
 * island names no page. So the walk runs from the pages — one page, one binding, one tag at a time
 * — and the projections are loaded as the pages name them, which keeps a projection nothing reaches
 * out of the map rather than in it under a page that does not call it.
 */
export const consumption = async (pages: readonly SourceFile[]): Promise<Consumption> => {
  const { corpus, asked } = markerCorpus();
  const islands: IslandFields[] = [];
  const unfollowed: string[] = [];
  const projections = new Set<string>();

  const resolve = async (bound: Bound, path: readonly string[]): Promise<unknown> =>
    'path' in bound
      ? valueAt(corpus, [...bound.path, ...path])
      : valueAt(await (await projectionAt(bound.module, bound.projection))(corpus), path);

  for (const { name, source } of pages) {
    const { bindings, components } = readPage(name, source);
    const reached = new Set<string>();

    for (const { component, hydrated, handed, unfollowed: unread } of components) {
      for (const reason of unread) {
        unfollowed.push(`${name} → ${component}: ${reason}`);
      }
      for (const { binding } of handed) reached.add(binding);

      if (handed.length === 0) continue;
      if (!hydrated) {
        unfollowed.push(`${name} → ${component}: handed published data, and Astro renders it on the server`);
        continue;
      }

      const props: Handover[] = [];
      for (const { binding, path } of handed) {
        const bound = bindings.get(binding) as Bound;
        const fields = [...carried(await resolve(bound, path))];

        if ('projection' in bound) projections.add(bound.projection);
        props.push('projection' in bound ? { projection: bound.projection, fields } : { fields });
      }

      islands.push({ island: component, page: name, handed: props });
    }

    // A binding that reaches no island is either dead, or a prop this did not read — a tag whose
    // attributes a `>` inside an expression cut short, say. Either way the page is doing something
    // with published data that the map does not report. The reader itself is bound to be taken
    // apart rather than handed on, so it is the one binding nothing is expected to reach.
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
