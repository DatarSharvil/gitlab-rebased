import { describe, expect, it } from 'vitest';
import { type Bucketing, bucket } from './buckets';
import { type Classifier, ISSUE } from './privacy';

// A made-up kind keeps the suite about the order, the two buckets and the log, not about any one schema.
interface Note {
  id: string;
  restricted: boolean;
  body: string;
}

const NOTES: Bucketing<Note, { id: string; body: string }, { id: string }> = {
  kind: ISSUE,
  facts: (note) => ({ confidential: note.restricted }),
  subject: (note) => `Note ${note.id}`,
  publish: (note) => (note.restricted ? null : { id: note.id, body: note.body }),
  redact: (note) => ({ id: note.id }),
};

const aNote = (overrides: Partial<Note> = {}): Note => ({
  id: '1',
  restricted: false,
  body: 'A note body',
  ...overrides,
});

// A classifier held still, so a test can vary the record's own facts against it.
const everythingPublic: Classifier = async () => ({ isPrivate: false, reason: 'public in this test' });
const everythingPrivate: Classifier = async () => ({ isPrivate: true, reason: 'private in this test' });
const onTheRecordsOwnFacts: Classifier = async (_kind, facts) => ({
  isPrivate: facts.confidential,
  reason: 'private in this test',
});

/** Four records with one redacted in the middle, so an order is something a test can see. */
const someRestricted = (): Note[] => [
  aNote({ id: '1' }),
  aNote({ id: '2', restricted: true }),
  aNote({ id: '3' }),
  aNote({ id: '4' }),
];

describe('bucket', () => {
  it('puts a record both its verdict and its own facts call public in the public bucket', async () => {
    const { publicBucket, privateBucket } = await bucket([aNote()], NOTES, everythingPublic);

    expect(publicBucket).toEqual([{ id: '1', body: 'A note body' }]);
    expect(privateBucket).toEqual([]);
  });

  it('puts a record its verdict redacts in the private bucket, in the shape that bucket carries', async () => {
    const { publicBucket, privateBucket } = await bucket([aNote()], NOTES, everythingPrivate);

    expect(publicBucket).toEqual([]);
    expect(privateBucket).toEqual([{ id: '1' }]);
  });

  it('redacts on the record’s own raw facts, with the verdict saying public', async () => {
    const { publicBucket, privateBucket } = await bucket([aNote({ restricted: true })], NOTES, everythingPublic);

    expect(publicBucket).toEqual([]);
    expect(privateBucket).toEqual([{ id: '1' }]);
  });

  // A public record is built from fields a redacted one may not publish, so a redacting verdict stops first.
  it('does not build the public record of a verdict that redacted it', async () => {
    const explodes: Bucketing<Note, never, { id: string }> = {
      ...NOTES,
      publish: () => {
        throw new Error('built a public record for a verdict that redacted it');
      },
    };

    await expect(bucket([aNote()], explodes, everythingPrivate)).resolves.toMatchObject({
      privateBucket: [{ id: '1' }],
    });
  });

  it('asks the classifier once per record, for the kind and the facts that record contributes', async () => {
    const asked: unknown[] = [];
    const recording: Classifier = async (kind, facts) => {
      asked.push([kind.noun, facts]);
      return { isPrivate: false, reason: 'public in this test' };
    };

    await bucket([aNote({ restricted: true })], NOTES, recording);

    expect(asked).toEqual([['Issue', { confidential: true }]]);
  });

  it('names what it redacted and the reason the verdict gave, for the caller to log', async () => {
    const { redactions } = await bucket([aNote(), aNote({ id: '2' })], NOTES, everythingPrivate);

    expect(redactions).toEqual([
      { subject: 'Note 1', reason: 'private in this test' },
      { subject: 'Note 2', reason: 'private in this test' },
    ]);
  });

  // One cause is a record the run may not publish; the other, a classifier that answered wrongly.
  it('blames the raw fact, not the verdict, when the two disagree', async () => {
    const { redactions } = await bucket([aNote({ restricted: true })], NOTES, everythingPublic);

    expect(redactions).toEqual([{ subject: 'Note 1', reason: 'raw visibility facts' }]);
  });

  it('names what a subject reads off the record as the log it goes to may carry it, and withholds it unsaid', async () => {
    const PATHS: typeof NOTES = { ...NOTES, subject: (note, ref) => `Note ${ref(note.body)}` };
    const saying = (value: string | number | null | undefined) => String(value);

    const unsaid = await bucket([aNote()], PATHS, everythingPrivate);
    const said = await bucket([aNote()], PATHS, everythingPrivate, { ref: saying });

    expect(unsaid.redactions.map(({ subject }) => subject)).toEqual(['Note <withheld>']);
    expect(said.redactions.map(({ subject }) => subject)).toEqual(['Note A note body']);
  });

  it('says nothing about records it published whole', async () => {
    const { redactions } = await bucket([aNote(), aNote({ id: '2' })], NOTES, everythingPublic);

    expect(redactions).toEqual([]);
  });

  it('keeps the order it was given, in each bucket', async () => {
    const { publicBucket, privateBucket } = await bucket(someRestricted(), NOTES, onTheRecordsOwnFacts);

    expect(publicBucket.map(({ id }) => id)).toEqual(['1', '3', '4']);
    expect(privateBucket.map(({ id }) => id)).toEqual(['2']);
  });

  // A kind whose schema is a union writes this, so a run's order is the given one, not bucket by bucket.
  it('carries every record in the order it was given, in the shape it is published in', async () => {
    const { published } = await bucket(someRestricted(), NOTES, onTheRecordsOwnFacts);

    expect(published).toEqual([
      { id: '1', body: 'A note body' },
      { id: '2' },
      { id: '3', body: 'A note body' },
      { id: '4', body: 'A note body' },
    ]);
  });
});

describe('bucket, for a run gathering public work alone', () => {
  const publicOnly = { publicOnly: true };

  it('withholds the private bucket a record its verdict redacted would have gone to', async () => {
    const { publicBucket, privateBucket } = await bucket([aNote()], NOTES, everythingPrivate, publicOnly);

    expect(publicBucket).toEqual([]);
    expect(privateBucket).toEqual([]);
  });

  it('withholds one redacted on the record’s own raw facts as well', async () => {
    const { privateBucket } = await bucket([aNote({ restricted: true })], NOTES, everythingPublic, publicOnly);

    expect(privateBucket).toEqual([]);
  });

  it('carries the public records, so a page still has the year it can publish', async () => {
    const { publicBucket, published } = await bucket(someRestricted(), NOTES, onTheRecordsOwnFacts, publicOnly);

    expect(publicBucket.map(({ id }) => id)).toEqual(['1', '3', '4']);
    expect(published.map((note) => note.id)).toEqual(['1', '3', '4']);
  });

  // The count is the run's own record of what it withheld; `logger.safe` is what keeps it out of CI.
  it('still names what it withheld, so the run can report the loss', async () => {
    const { redactions } = await bucket(someRestricted(), NOTES, onTheRecordsOwnFacts, publicOnly);

    expect(redactions).toEqual([{ subject: 'Note 2', reason: 'private in this test' }]);
  });

  it('leaves a run that was not told to gather public work alone untouched', async () => {
    const { privateBucket } = await bucket([aNote()], NOTES, everythingPrivate, { publicOnly: false });

    expect(privateBucket).toEqual([{ id: '1' }]);
  });
});
