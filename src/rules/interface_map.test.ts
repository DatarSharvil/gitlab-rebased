import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { declared, fetchingOf, sourceOf } from '~/cli/interface_map/fetching';
import { interfaceMap, MAP_FILE } from '~/cli/interface_map/map';
import { publishedRecords } from '~/cli/interface_map/published_fields';
import { render } from '~/cli/interface_map/render';
import { sourcesOf } from './tree';

const committed = (): string => readFileSync(MAP_FILE, 'utf8');

/** Which collection a file's fields belong to, where the file publishes only one and does not say. */
const soleCollection = (file: string): string => {
  const collections = [
    ...new Set(
      publishedRecords()
        .filter((records) => records.file === file)
        .map(({ collection }) => collection),
    ),
  ];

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

    if (ENDS_THEM.test(line)) file = '';
    else if (section) [file, collection] = [section[1], soleCollection(section[1])];
    else if (inside) collection = inside[1];
    else if (field && file !== '') named.add(`${file}.${collection}.${field[1]}`);
  }

  return named;
};

const KEPT_FOR_THE_PUBLISH_CHECK = 'The service asks GitLab for the record by it before it stores a sent report';

const A_PUBLIC_BUCKET_ASSERTION = 'Its schema is a literal, so a record that is not public fails to parse';

const UNREAD: Record<string, string> = {
  'assigned_merge_requests.mergeRequests.commentCounts': 'One schema serves all three merge request files, and pages read this off the other two', // biome-ignore format: one reason a line
  'assigned_merge_requests.mergeRequests.iid': KEPT_FOR_THE_PUBLISH_CHECK,
  'assigned_merge_requests.mergeRequests.projectVisibility': A_PUBLIC_BUCKET_ASSERTION,
  'authored_merge_requests.mergeRequests.iid': KEPT_FOR_THE_PUBLISH_CHECK,
  'authored_merge_requests.mergeRequests.projectVisibility': A_PUBLIC_BUCKET_ASSERTION,
  'epics.epics.confidential': A_PUBLIC_BUCKET_ASSERTION,
  'issues.issues.confidential': A_PUBLIC_BUCKET_ASSERTION,
  'issues.issues.iid': KEPT_FOR_THE_PUBLISH_CHECK,
  'issues.issues.issueId': 'The one identifier a redacted issue carries',
  'reviewed_merge_requests.mergeRequests.iid': KEPT_FOR_THE_PUBLISH_CHECK,
  'reviewed_merge_requests.mergeRequests.projectVisibility': A_PUBLIC_BUCKET_ASSERTION,
};

/** What a processor is written in, found by the file it publishes: every one is named for it. */
const processor = (name: string): string | undefined =>
  sourcesOf('cli').find(({ name: module }) => module.endsWith(`/${name}_etl.ts`))?.source;

describe('the data interface map', () => {
  it('is what the code it describes would generate today', async () => {
    expect(
      committed(),
      'doc/generated/DataInterfaceMap.md is not what the code would generate. Run `pnpm map:generate`, and let the new rows be reviewed as part of this change.',
    ).toBe(render(await interfaceMap()));
  });

  it('leaves no published field with no consumer anywhere', async () => {
    expect(
      (await interfaceMap()).unread,
      'A published field is read by no page and by no processor. Either something should read it, or the gather should stop fetching it.',
    ).toEqual(Object.keys(UNREAD));
  });

  it('leaves no projection naming a field that does not exist', async () => {
    expect(
      (await interfaceMap()).phantom,
      'A projection asks a record for a field it does not carry. `fields()` skips a key a record lacks, so this narrows a page rather than failing.',
    ).toEqual([]);
  });

  // The map is the only account of what a page publishes, so a gap in it reads as a field nothing renders.
  it('lost sight of nothing a page has published data in its hands for', async () => {
    expect(
      (await interfaceMap()).unfollowed,
      'The walk could not follow published data a page holds, so the map understates what that page publishes. Spell the prop as a binding it can follow, or hand the island a projection.',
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
      const real = new Set(
        publishedRecords()
          .filter((records) => records.file === file && records.collection === collection)
          .flatMap(({ fields: had }) => had),
      );

      return fields.filter((field) => !real.has(field)).map((field) => `${file}.${collection}.${field}`);
    });

    expect(short, 'src/cli/interface_map/fetching.ts does not say how these are fetched.').toEqual([]);
    expect(over, 'src/cli/interface_map/fetching.ts names fields no schema has.').toEqual([]);
  });

  it('claims a field is taken back off the run only by a processor that names it, and only where no island is handed it', async () => {
    const claims = publishedRecords().flatMap(({ file, collection }) =>
      Object.entries(fetchingOf(file, collection)?.readBack ?? {}).map(([field, by]) => ({
        key: `${file}.${collection}.${field}`,
        field,
        by,
      })),
    );
    const shown = new Set(
      (await interfaceMap()).files.flatMap(({ file, rows }) =>
        rows.flatMap((row) => (row.islands.length > 0 ? [`${file}.${row.collection}.${row.field}`] : [])),
      ),
    );

    expect(claims.length).toBeGreaterThan(0);
    expect(
      [...new Set(claims.filter(({ by, field }) => !new RegExp(`\\b${field}\\b`).test(processor(by) ?? '')).map(({ key, by }) => `${key} ← ${by}`))], // biome-ignore format: the records read a row at a time
      'A field is declared taken back off the run by a processor whose source never names it.',
    ).toEqual([]);
    expect(
      [...new Set(claims.filter(({ key }) => shown.has(key)).map(({ key }) => key))],
      'A field is declared taken back off the run, and an island is handed it as well.',
    ).toEqual([]);
  });

  it.each([
    ['a field of a file that publishes one collection', '### `issues` — 1 API request\n| `weight` | public |', ['issues.issues.weight']], // biome-ignore format: one case a line
    ['a field under the collection it belongs to', '### `a_file` — 1 API request\n**`things`**\n| `id` | public |', ['a_file.things.id']], // biome-ignore format: one case a line
    ['no field before the first section', '| `weight` | public |', []],
    ['no island under the heading that ends them', '### `issues` — 1 API request\n## Read by island\n| `MergeRequestStats` | stats |', []], // biome-ignore format: one case a line
  ])('reads %s', (_case, source, expected) => {
    expect([...mapped(source)]).toEqual(expected);
  });
});
