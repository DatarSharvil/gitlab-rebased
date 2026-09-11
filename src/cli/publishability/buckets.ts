import type { Classifier, RecordFacts, RecordKind } from './privacy';

/** What was redacted and why, for the caller to log. Deciding and reporting stay apart. */
export interface Redaction {
  subject: string;
  reason: string;
}

/** Where a run's records of one kind ended up. */
export interface Buckets<Open, Redacted> {
  publicBucket: Open[];
  privateBucket: Redacted[];
}

/** The two buckets, and what the run owes the job log for the records it withheld. */
export interface Bucketed<Open, Redacted> extends Buckets<Open, Redacted> {
  /**
   * Every record in the order it was given, in whichever of its two shapes it is published in.
   * Both buckets reach disk, so this is the whole of them — for a kind whose schema is a union
   * rather than a pair of arrays, it is the one array that kind writes.
   */
  published: (Open | Redacted)[];
  redactions: Redaction[];
}

/**
 * How one kind of record reaches its buckets. Everything here reads one record: the order the two
 * tests run in, and the one form a redaction takes, are what the module below owns.
 */
export interface Bucketing<Raw, Open, Redacted> {
  kind: RecordKind;
  /** What this record contributes to its own verdict. */
  facts: (record: Raw) => RecordFacts;
  /** What a log line calls this record. */
  subject: (record: Raw) => string;
  /**
   * The record a public bucket carries, or `null` when the record's own raw facts contradict what
   * that bucket declares. The verdict already fails closed; this second test is what narrows a raw
   * fact to the literal a public record asserts, so a disagreement redacts rather than ending the
   * run at the parse.
   */
  publish: (record: Raw) => Open | null;
  /** The same record with everything a private bucket may not carry left off. */
  redact: (record: Raw) => Redacted;
}

// The reason a raw fact gives when it contradicts the verdict beside it.
const RAW_FACTS = 'raw visibility facts';

/**
 * Which bucket each record belongs in, and the record that bucket publishes. The verdict is asked
 * first and settles it alone when it redacts: the public record is built from fields a redacted
 * one may not carry, so it is never built for a record the verdict has already withheld.
 */
export const bucket = async <Raw, Open, Redacted>(
  records: Raw[],
  bucketing: Bucketing<Raw, Open, Redacted>,
  classify: Classifier,
): Promise<Bucketed<Open, Redacted>> => {
  const publicBucket: Open[] = [];
  const privateBucket: Redacted[] = [];
  const published: (Open | Redacted)[] = [];
  const redactions: Redaction[] = [];

  for (const record of records) {
    const { isPrivate, reason } = await classify(bucketing.kind, bucketing.facts(record));
    const open = isPrivate ? null : bucketing.publish(record);

    if (open === null) {
      redactions.push({ subject: bucketing.subject(record), reason: isPrivate ? reason : RAW_FACTS });
      const redacted = bucketing.redact(record);
      privateBucket.push(redacted);
      published.push(redacted);
      continue;
    }

    publicBucket.push(open);
    published.push(open);
  }

  return { publicBucket, privateBucket, published, redactions };
};
