import type { Logger } from '../run/logger';
import { loggableRef } from './loggable_ref';
import type { Classifier, RecordFacts, RecordKind } from './privacy';

export interface Redaction {
  subject: string;
  reason: string;
}

export interface Buckets<Open, Redacted> {
  publicBucket: Open[];
  privateBucket: Redacted[];
}

export interface Bucketed<Open, Redacted> extends Buckets<Open, Redacted> {
  /** Every record in the order it was given: both buckets reach disk, so this is the whole of them. */
  published: (Open | Redacted)[];
  redactions: Redaction[];
}

export interface Bucketing<Raw, Open, Redacted> {
  kind: RecordKind;
  facts: (record: Raw) => RecordFacts;
  /** What a log line calls this record, an identifier in it named through `ref`. */
  subject: (record: Raw, ref: Logger['ref']) => string;
  /** `null` where the record's raw facts contradict the bucket: a disagreement redacts, it does not fail the parse. */
  publish: (record: Raw) => Open | null;
  /** The same record with everything a private bucket may not carry left off. */
  redact: (record: Raw) => Redacted;
}

const RAW_FACTS = 'raw visibility facts';

export interface BucketOptions {
  /** Withholds the private bucket rather than redacting into it: an empty one reads as "there is none". */
  publicOnly?: boolean;
  ref?: Logger['ref'];
}

const WITHHELD: Logger['ref'] = (value) => loggableRef(value, 'other');

export const bucket = async <Raw, Open, Redacted>(
  records: Raw[],
  bucketing: Bucketing<Raw, Open, Redacted>,
  classify: Classifier,
  { publicOnly = false, ref = WITHHELD }: BucketOptions = {},
): Promise<Bucketed<Open, Redacted>> => {
  const publicBucket: Open[] = [];
  const privateBucket: Redacted[] = [];
  const published: (Open | Redacted)[] = [];
  const redactions: Redaction[] = [];

  for (const record of records) {
    const { isPrivate, reason } = await classify(bucketing.kind, bucketing.facts(record));
    // The verdict first, and alone when it redacts: a public record is built from fields a redacted one may not carry.
    const open = isPrivate ? null : bucketing.publish(record);

    if (open === null) {
      redactions.push({ subject: bucketing.subject(record, ref), reason: isPrivate ? reason : RAW_FACTS });
      if (publicOnly) {
        continue;
      }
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
