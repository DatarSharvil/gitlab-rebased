import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { classifying, EVERYTHING_PRIVATE, EVERYTHING_PUBLIC } from '../testing/classifier';
import { type Bucketing, bucket, open, shared } from './buckets';
import { EPIC, ISSUE, type RecordFacts } from './privacy';

interface Note {
  id: string;
  restricted: boolean;
  body: string;
}

const FIELDS = { id: shared(z.string()), body: open(z.string()) };

const NOTES: Bucketing<Note, typeof FIELDS> = {
  kind: ISSUE,
  fields: FIELDS,
  facts: (note) => ({ confidential: note.restricted, projectVisibility: 'public' }),
  subject: (note) => `Note ${note.id}`,
  shared: (note) => ({ id: note.id }),
  publish: (note) => ({ body: note.body }),
  redact: () => ({}),
};

const aNote = (overrides: Partial<Note> = {}): Note => ({
  id: '1',
  restricted: false,
  body: 'A note body',
  ...overrides,
});

const onTheRecordsOwnFacts = classifying((_kind, facts) => ({
  isPrivate: facts.confidential,
  reason: 'private in this test',
}));

const someRestricted = (): Note[] => [
  aNote({ id: '1' }),
  aNote({ id: '2', restricted: true }),
  aNote({ id: '3' }),
  aNote({ id: '4' }),
];

describe('bucket', () => {
  it('does not build the public record of a verdict that redacted it', async () => {
    const explodes = {
      ...NOTES,
      publish: () => {
        throw new Error('built a public record for a verdict that redacted it');
      },
    };

    await expect(bucket([aNote()], explodes, EVERYTHING_PRIVATE)).resolves.toMatchObject({
      privateBucket: [{ id: '1' }],
    });
  });

  it('names what it redacted and the reason the verdict gave, for the caller to log', async () => {
    const { redactions } = await bucket([aNote(), aNote({ id: '2' })], NOTES, EVERYTHING_PRIVATE);

    expect(redactions).toEqual([
      { subject: 'Note 1', reason: 'private in this test' },
      { subject: 'Note 2', reason: 'private in this test' },
    ]);
  });

  it('names what a subject reads off the record as the log it goes to may carry it, and withholds it unsaid', async () => {
    const PATHS: typeof NOTES = { ...NOTES, subject: (note, ref) => `Note ${ref(note.body)}` };
    const saying = (value: string | number | null | undefined) => String(value);

    const unsaid = await bucket([aNote()], PATHS, EVERYTHING_PRIVATE);
    const said = await bucket([aNote()], PATHS, EVERYTHING_PRIVATE, { ref: saying });

    expect(unsaid.redactions.map(({ subject }) => subject)).toEqual(['Note <withheld>']);
    expect(said.redactions.map(({ subject }) => subject)).toEqual(['Note A note body']);
  });

  it('keeps the order it was given, in each bucket', async () => {
    const { publicBucket, privateBucket } = await bucket(someRestricted(), NOTES, onTheRecordsOwnFacts);

    expect(publicBucket.map(({ id }) => id)).toEqual(['1', '3', '4']);
    expect(privateBucket.map(({ id }) => id)).toEqual(['2']);
  });
});

describe('bucket, on a record whose raw facts say it is not public', () => {
  const withFacts = (kind: typeof ISSUE, facts: RecordFacts) => ({ ...NOTES, kind, facts: () => facts });

  it.each([
    ['flagged confidential', ISSUE, { confidential: true, projectVisibility: 'public' }],
    ['in a project that is not public', ISSUE, { confidential: false, projectVisibility: 'private' }],
    ['in a project it could not read', ISSUE, { confidential: false }],
    ['in a group that is not public', ISSUE, { confidential: false, projectVisibility: 'public', groupVisibility: 'private' }], // biome-ignore format: one case a line
    ['in a group it could not read', ISSUE, { confidential: false, projectVisibility: 'public', groupRef: 'a-group' }], // biome-ignore format: one case a line
    ['of a group that is not public', EPIC, { confidential: false, groupVisibility: 'internal' }],
    ['of a group it could not read', EPIC, { confidential: false }],
  ])('redacts one %s, where the verdict says public, and blames the raw facts', async (_case, kind, facts) => {
    const { publicBucket, redactions } = await bucket([aNote()], withFacts(kind, facts), EVERYTHING_PUBLIC);

    expect(publicBucket).toEqual([]);
    expect(redactions).toEqual([{ subject: 'Note 1', reason: 'raw visibility facts' }]);
  });

  it.each([
    ['in a public project in no group', ISSUE, { confidential: false, projectVisibility: 'public' }],
    ['of a public group', EPIC, { confidential: false, groupVisibility: 'public' }],
  ])('publishes one %s', async (_case, kind, facts) => {
    const { publicBucket } = await bucket([aNote()], withFacts(kind, facts), EVERYTHING_PUBLIC);

    expect(publicBucket).toEqual([{ id: '1', body: 'A note body' }]);
  });
});

describe('bucket, for a run gathering public work alone', () => {
  const publicOnly = { publicOnly: true };

  it('withholds the private bucket a record its verdict redacted would have gone to', async () => {
    const { publicBucket, privateBucket } = await bucket([aNote()], NOTES, EVERYTHING_PRIVATE, publicOnly);

    expect(publicBucket).toEqual([]);
    expect(privateBucket).toEqual([]);
  });

  it('carries the public records, so a page still has the year it can publish', async () => {
    const { publicBucket } = await bucket(someRestricted(), NOTES, onTheRecordsOwnFacts, publicOnly);

    expect(publicBucket.map(({ id }) => id)).toEqual(['1', '3', '4']);
  });

  it('still names what it withheld, so the run can report the loss', async () => {
    const { redactions } = await bucket(someRestricted(), NOTES, onTheRecordsOwnFacts, publicOnly);

    expect(redactions).toEqual([{ subject: 'Note 2', reason: 'private in this test' }]);
  });
});
