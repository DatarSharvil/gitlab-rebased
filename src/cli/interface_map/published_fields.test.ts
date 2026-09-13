import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { PUBLISHED_FILES } from '../published_data';
import { type PublishedRecords, publishedRecords } from './published_fields';

const forFile = (file: string) => publishedRecords().filter((records) => records.file === file);

/** What the map calls a set of records: the collection, and which bucket of it where there are two. */
const label = ({ collection, bucket }: PublishedRecords): string => (bucket ? `${collection} (${bucket})` : collection);

const fieldsOf = (file: string, bucket: string): readonly string[] =>
  forFile(file).find((candidate) => label(candidate) === bucket)?.fields ?? [];

describe('the published fields', () => {
  it('covers every published file, and nothing that is not one', () => {
    expect([...new Set(publishedRecords().map(({ file }) => file))]).toEqual(PUBLISHED_FILES);
  });

  it('splits a record family into the two buckets its schema names', () => {
    expect(forFile('issues').map(label)).toEqual(['issues (public)', 'issues (private)']);
    expect(fieldsOf('issues', 'issues (private)')).toContain('issueId');
    // The two buckets differ, or a map of one of them would do for both.
    expect(fieldsOf('issues', 'issues (public)')).not.toContain('issueId');
    expect(fieldsOf('issues', 'issues (private)')).not.toContain('title');
  });

  it('splits a family the graph discriminates on its privacy flag the same way', () => {
    expect(forFile('network_graph').map(label)).toEqual([
      'epics (public)',
      'epics (private)',
      'issues (public)',
      'issues (private)',
      'mergeRequests (public)',
      'mergeRequests (private)',
    ]);
    // The arms are told apart by the flag rather than by their order, which differs between the
    // graph's three families: the epic union declares the private arm first and the other two last.
    expect(fieldsOf('network_graph', 'issues (public)')).toContain('linkedIssueIds');
    expect(fieldsOf('network_graph', 'issues (private)')).not.toContain('linkedIssueIds');
  });

  it('stands a file that holds one flat record as records of its own, in neither bucket', () => {
    expect(forFile('run_capabilities').map(label)).toEqual(['run_capabilities']);
    expect(fieldsOf('run_capabilities', 'run_capabilities')).toEqual([
      'epics',
      'assignedEpics',
      'issueWeight',
      'issueBlocking',
      'diffStats',
    ]);
    expect(forFile('user_info').map(label)).toEqual(['user_info']);
  });

  it('names a collection published in neither bucket after the records in it', () => {
    expect(forFile('user_details').map(label)).toEqual(['users']);
    expect(fieldsOf('user_details', 'users')).toContain('starredProjects');
  });

  it('reads a field the schema made optional, which a run that found none would not publish', () => {
    expect(fieldsOf('issues', 'issues (public)')).toContain('projectGroupFullPath');
    expect(fieldsOf('network_graph', 'epics (public)')).toContain('parentId');
  });

  // The walk above reads zod's own view of a schema, which no published schema states in a type.
  // These are the four shapes the published schemas are built out of, so a fifth one arriving
  // fails here rather than dropping its fields out of the map.
  it.each([
    ['a family in two named buckets', { publicThings: z.array(z.object({ a: z.string() })) }, ['things (public)']],
    ['a collection in one', { things: z.array(z.object({ a: z.string() })) }, ['things']],
    [
      'a family discriminated on its privacy flag',
      {
        things: z.array(
          z.discriminatedUnion('isPrivate', [
            z.object({ isPrivate: z.literal(false), a: z.string() }),
            z.object({ isPrivate: z.literal(true) }),
          ]),
        ),
      },
      ['things (public)', 'things (private)'],
    ],
    ['a flat record', { a: z.string(), b: z.number() }, ['file']],
  ])('reads %s', (_case, shape, expected) => {
    expect(publishedRecords({ file: z.object(shape) }).map(label)).toEqual(expected);
  });

  // And a fifth shape must not read as a file with nothing published in it. The map is only worth
  // what it is exhaustive about, so a schema this cannot read stops the generator rather than
  // quietly leaving its fields out — which a regenerate-and-commit would then make look intended.
  it.each([
    ['a file that is not an object', z.array(z.object({ a: z.string() }))],
    ['records this reads no fields off', z.object({ things: z.array(z.string()) })],
    ['a bucket whose discriminator is not a literal on every arm', z.object({ things: z.array(z.discriminatedUnion('isPrivate', [z.object({ isPrivate: z.boolean(), a: z.string() }), z.object({ isPrivate: z.literal(true) })] as never)) })], // prettier-ignore
    ['a record with no fields', z.object({ things: z.array(z.object({})) })],
  ])('refuses to read %s', (_case, schema) => {
    expect(() => publishedRecords({ file: schema as z.ZodType })).toThrow();
  });
});
