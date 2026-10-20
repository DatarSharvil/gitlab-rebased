import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { type PublishedRecords, publishedRecords } from './published_fields';

const forFile = (file: string) => publishedRecords().filter((records) => records.file === file);

const label = ({ collection, bucket }: PublishedRecords): string => (bucket ? `${collection} (${bucket})` : collection);

const fieldsOf = (file: string, bucket: string): readonly string[] =>
  forFile(file).find((candidate) => label(candidate) === bucket)?.fields ?? [];

describe('the published fields', () => {
  it('splits a record family into the two buckets its schema names', () => {
    expect(forFile('issues').map(label)).toEqual(['issues (public)', 'issues (private)']);
    expect(fieldsOf('issues', 'issues (private)')).toContain('issueId');
    expect(fieldsOf('issues', 'issues (public)')).not.toContain('issueId');
    expect(fieldsOf('issues', 'issues (private)')).not.toContain('title');
  });

  it('stands a file that holds one flat record as records of its own, in neither bucket', () => {
    expect(forFile('run_capabilities').map(label)).toEqual(['run_capabilities']);
    expect(fieldsOf('run_capabilities', 'run_capabilities')).toEqual([
      'epics',
      'assignedEpics',
      'issueWeight',
      'issueBlocking',
      'diffStats',
      'privateWork',
      'activityEvents',
    ]);
    expect(forFile('user_info').map(label)).toEqual(['user_info']);
  });

  it('names a collection published in neither bucket after the records in it', () => {
    expect(forFile('user_details').map(label)).toEqual(['users']);
    expect(fieldsOf('user_details', 'users')).toContain('starredProjects');
  });

  it('reads a field the schema made optional, which a run that found none would not publish', () => {
    expect(fieldsOf('authored_merge_requests', 'mergeRequests (public)')).toContain('labels');
  });

  it.each([
    ['a family in two named buckets', { publicThings: z.array(z.object({ a: z.string() })) }, ['things (public)']],
    ['a collection in one', { things: z.array(z.object({ a: z.string() })) }, ['things']],
    ['a flat record', { a: z.string(), b: z.number() }, ['file']],
  ])('reads %s', (_case, shape, expected) => {
    expect(publishedRecords({ file: z.object(shape) }).map(label)).toEqual(expected);
  });

  it.each([
    ['a file that is not an object', z.array(z.object({ a: z.string() }))],
    ['records this reads no fields off', z.object({ things: z.array(z.string()) })],
    ['a record with no fields', z.object({ things: z.array(z.object({})) })],
  ])('refuses to read %s', (_case, schema) => {
    expect(() => publishedRecords({ file: schema as z.ZodType })).toThrow();
  });
});
