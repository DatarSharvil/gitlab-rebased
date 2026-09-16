import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { declared, fetchingOf, sourceOf } from '~/cli/interface_map/fetching';
import { interfaceMap, MAP_FILE } from '~/cli/interface_map/map';
import { publishedRecords } from '~/cli/interface_map/published_fields';
import { render } from '~/cli/interface_map/render';
import { sourcesOf } from './tree';

// `doc/DataInterfaceMap.md` says what every published field is, what it costs and who reads it. A
// hand-kept inventory of that is wrong within a release, so it is generated — and a generated file
// nothing checks is wrong just as quietly, because nobody regenerates it. This is both halves: the
// committed map must name every published field, and every field it names must still exist.
//
// The second suite rules on what the map is assembled from, which is the tree as well: the
// declaration beside the schemas it describes, the projection modules against the pages that call
// them, and the pages against the islands they hand published data to.

const committed = (): string => readFileSync(MAP_FILE, 'utf8');

/** Which collection a file's fields belong to, where the file publishes only one and does not say. */
const soleCollection = (file: string): string => {
  const collections = [...new Set(publishedRecords().filter((records) => records.file === file).map(({ collection }) => collection))]; // prettier-ignore

  return collections.length === 1 ? collections[0] : '';
};

/** A field section, the collection heading inside one, a field row, and the heading that ends them all. */
const SECTION = /^### `(\w+)`/;
const COLLECTION = /^\*\*`(\w+)`\*\*$/;
const FIELD = /^\| `(\w+)` \|/;
const ENDS_THEM = /^## /;

/** Every field the committed map names, read back out of it as the key the schemas would give it. */
const mapped = (source: string): Set<string> => {
  const named = new Set<string>();
  let file = '';
  let collection = '';

  for (const line of source.split('\n')) {
    const section = SECTION.exec(line);
    const inside = COLLECTION.exec(line);
    const field = FIELD.exec(line);

    // The island table's rows are the same shape as a field's and are not fields, so the heading
    // that ends the field sections ends the reading: `## Read by island` follows all of them.
    if (ENDS_THEM.test(line)) file = '';
    else if (section) [file, collection] = [section[1], soleCollection(section[1])];
    else if (inside) collection = inside[1];
    else if (field && file !== '') named.add(`${file}.${collection}.${field[1]}`);
  }

  return named;
};

/** The same keys off the schemas, which is what the map is short of or long on. */
const published = (): Set<string> =>
  new Set(
    publishedRecords().flatMap(({ file, collection, fields }) =>
      fields.map((field) => `${file}.${collection}.${field}`),
    ),
  );

/**
 * Fields the gather pays for, publishes, and nothing reads: no page, and no later processor taking
 * the record set back off the run. Each is a field to delete or a figure to write, and both are somebody's
 * decision rather than this rule's. Counted rather than judged, as the rules beside this one count:
 * a third fails here and is ruled on in review.
 *
 * The one left on a merge request is the assigned file's alone, and the schema the three variants
 * share is why it stays: dropping it drops the same field from the two files that do read it.
 */
const UNREAD = ['assigned_merge_requests.mergeRequests.commentCounts', 'issues.issues.issueId'];

const PROJECTIONS = 'src/web/projections';
const AN_EXPORT = /^export const (\w+) = /gm;

/** Every projection the tree exports, which is every one a page could be calling. */
const exported = (): string[] =>
  sourcesOf('web')
    .filter(({ name }) => name.startsWith(`${PROJECTIONS}/`) && name.endsWith('Sources.ts'))
    .flatMap(({ source }) => [...source.matchAll(AN_EXPORT)].map(([, name]) => name));

/** What a processor is written in, found by the file it publishes: every one is named for it. */
const processor = (name: string): string | undefined =>
  sourcesOf('cli').find(({ name: module }) => module.endsWith(`/${name}_etl.ts`))?.source;

describe('the data interface map', () => {
  it('names every published field there is', () => {
    const missing = [...published()].filter((field) => !mapped(committed()).has(field));

    expect(missing, 'Published fields the committed map does not name. Run `pnpm map:generate`.').toEqual([]);
  });

  it('names no field that no longer exists', () => {
    const gone = [...mapped(committed())].filter((field) => !published().has(field));

    expect(gone, 'The committed map names fields no schema has. Run `pnpm map:generate`.').toEqual([]);
  });

  // Both rules above compare field names, so a change to what a field costs or who reads it passes
  // them. This is the rest of the file: every other column, and the reading grouped by island.
  it('is what the code it describes would generate today', async () => {
    expect(
      committed(),
      'doc/DataInterfaceMap.md is not what the code would generate. Run `pnpm map:generate`, and let the new rows be reviewed as part of this change.', // prettier-ignore
    ).toBe(render(await interfaceMap()));
  });

  it('leaves no published field with no consumer anywhere', async () => {
    expect(
      (await interfaceMap()).unread,
      'A published field is read by no page and by no processor. Either something should read it, or the gather should stop fetching it.', // prettier-ignore
    ).toEqual(UNREAD);
  });

  it('leaves no projection naming a field that does not exist', async () => {
    expect(
      (await interfaceMap()).phantom,
      'A projection asks a record for a field it does not carry. `fields()` skips a key a record lacks, so this narrows a page rather than failing.', // prettier-ignore
    ).toEqual([]);
  });
});

describe('what the map is built from', () => {
  it('declares how every published field is fetched, and nothing that is not one', () => {
    const short = publishedRecords().flatMap(({ file, collection, fields }) =>
      fields
        .filter((field) => sourceOf(file, collection, field) === undefined)
        .map((field) => `${file}.${collection}.${field}`),
    );
    const over = declared().flatMap(({ file, collection, fields }) => {
      const real = new Set(publishedRecords().filter((records) => records.file === file && records.collection === collection).flatMap(({ fields: had }) => had)); // prettier-ignore

      return fields.filter((field) => !real.has(field)).map((field) => `${file}.${collection}.${field}`);
    });

    expect(short, 'src/cli/interface_map/fetching.ts does not say how these are fetched.').toEqual([]);
    expect(over, 'src/cli/interface_map/fetching.ts names fields no schema has.').toEqual([]);
  });

  // A read-back is the one claim in the declaration the generator cannot check for itself: it says
  // a field exists for a later processor rather than for a page, and retires it from the rule about
  // fields nothing reads. Both halves are held to something — the processor has to name the field,
  // and no page may be reading it, so a field that gains a projection leaves a claim that fails.
  it('claims a field is taken back off the run only by a processor that names it, and only where no island is handed it', async () => {
    const claims = publishedRecords().flatMap(({ file, collection }) =>
      Object.entries(fetchingOf(file, collection)?.readBack ?? {}).map(([field, by]) => ({
        key: `${file}.${collection}.${field}`,
        field,
        by,
      })),
    );
    const shown = new Set((await interfaceMap()).files.flatMap(({ file, rows }) => rows.flatMap((row) => (row.islands.length > 0 ? [`${file}.${row.collection}.${row.field}`] : [])))); // prettier-ignore

    expect(claims.length).toBeGreaterThan(10);
    expect(
      [...new Set(claims.filter(({ by, field }) => !new RegExp(`\\b${field}\\b`).test(processor(by) ?? '')).map(({ key, by }) => `${key} ← ${by}`))], // prettier-ignore
      'A field is declared taken back off the run by a processor whose source never names it.',
    ).toEqual([]);
    expect(
      [...new Set(claims.filter(({ key }) => shown.has(key)).map(({ key }) => key))],
      'A field is declared taken back off the run, and an island is handed it as well.',
    ).toEqual([]);
  });

  // The consumer half of the map is built by running the projections the pages call. A projection
  // no page calls is one this never runs, and every field only it reads would read as unconsumed.
  it('called every projection the tree exports', async () => {
    const { projections } = await interfaceMap();

    expect(exported().length).toBeGreaterThan(15);
    expect(exported().filter((projection) => !projections.includes(projection))).toEqual([]);
  });

  // The map is an account of what reaches each island, so an account with a hole in it is worse
  // than none: published data the walk lost sight of reads as a field nothing renders. A prop
  // spelled so the reader cannot follow it, a binding no island is handed, and a component Astro
  // renders on the server are the three ways that happens, and each fails here naming itself.
  it('followed every last thing the pages do with the published data', async () => {
    expect(
      (await interfaceMap()).unfollowed,
      'A page has published data somewhere the map does not report. Whatever it is doing with it, the map is silent about it.', // prettier-ignore
    ).toEqual([]);
  });

  // The two rules at the top compare sets, so a parse that read nothing would report neither a
  // field missing nor a field too many. This says the map was read, and what reading it found.
  it('read the committed map to say so', () => {
    expect(mapped(committed()).size).toBeGreaterThan(100);
    expect(mapped(committed())).toContain('issues.issues.commentCounts');
    expect(mapped(committed())).toContain('network_graph.mergeRequests.issueIds');
  });

  // And the reading above is four regexes over a generated document, every one of which the
  // generator could spell differently tomorrow. These are the four spellings it writes.
  it.each([
    ['a field of a file that publishes one collection', '### `issues` — 1 API request\n| `weight` | public |', ['issues.issues.weight']], // prettier-ignore
    ['a field under the collection it belongs to', '### `network_graph` — 1 API request\n**`epics`**\n| `id` | public |', ['network_graph.epics.id']], // prettier-ignore
    ['no field before the first section', '| `weight` | public |', []],
    ['no island under the heading that ends them', '### `issues` — 1 API request\n## Read by island\n| `MergeRequestStats` | stats |', []], // prettier-ignore
  ])('reads %s', (_case, source, expected) => {
    expect([...mapped(source)]).toEqual(expected);
  });
});
