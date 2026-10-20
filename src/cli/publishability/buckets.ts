import { z } from 'zod';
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
  redactions: Redaction[];
}

interface Sides {
  readonly open?: z.ZodType;
  readonly redacted?: z.ZodType;
  readonly shared?: true;
}

export type Fields = Readonly<Record<string, Sides>>;

type Side = 'open' | 'redacted';

export const shared = <T extends z.ZodType>(schema: T) => ({ open: schema, redacted: schema, shared: true }) as const;

export const open = <T extends z.ZodType>(schema: T) => ({ open: schema }) as const;

export const redacted = <T extends z.ZodType>(schema: T) => ({ redacted: schema }) as const;

export const split = <O extends z.ZodType, R extends z.ZodType>(openSchema: O, redactedSchema: R) =>
  ({ open: openSchema, redacted: redactedSchema }) as const;

const each = <S extends z.core.$ZodShape, A>(shape: S, side: (schema: z.ZodType) => A): object =>
  Object.fromEntries(Object.entries(shape).map(([name, schema]) => [name, side(schema as z.ZodType)]));

export const everyShared = <S extends z.core.$ZodShape>(shape: S) =>
  each(shape, shared) as { [K in keyof S]: { readonly open: S[K]; readonly redacted: S[K]; readonly shared: true } };

export const everyOpen = <S extends z.core.$ZodShape>(shape: S) =>
  each(shape, open) as { [K in keyof S]: { readonly open: S[K] } };

export const PRIVATE_FLAG = split(z.literal(false), z.literal(true));

type SideOf<Field, S extends Side> = Field extends Record<S, infer T extends z.ZodType> ? T : never;

type ShapeOf<F extends Fields, S extends Side> = {
  -readonly [K in keyof F as F[K] extends Record<S, z.ZodType> ? K : never]: SideOf<F[K], S>;
};

type SharedKeys<F extends Fields> = { [K in keyof F]: F[K] extends { shared: true } ? K : never }[keyof F];

export type Published<F extends Fields, S extends Side> = z.infer<z.ZodObject<ShapeOf<F, S>>>;

export interface Bucketing<Raw, F extends Fields> {
  readonly kind: RecordKind;
  readonly fields: F;
  readonly facts: (record: Raw) => RecordFacts;
  readonly subject: (record: Raw, ref: Logger['ref']) => string;
  readonly shared: (record: Raw) => Pick<Published<F, 'open'>, Extract<keyof Published<F, 'open'>, SharedKeys<F>>>;
  readonly publish: (record: Raw) => Omit<Published<F, 'open'>, SharedKeys<F>>;
  readonly redact: (record: Raw) => Omit<Published<F, 'redacted'>, SharedKeys<F>>;
}

const schemaOf = <F extends Fields, S extends Side>(fields: F, side: S) =>
  z
    .object(
      Object.fromEntries(
        Object.entries(fields).flatMap(([name, sides]) => (sides[side] ? [[name, sides[side]]] : [])),
      ) as ShapeOf<F, S>,
    )
    .strict();

export const schemasOf = <F extends Fields>({ fields }: { fields: F }) => ({
  open: schemaOf(fields, 'open'),
  redacted: schemaOf(fields, 'redacted'),
});

const publicOnItsFace = ({ hostedBy }: RecordKind, facts: RecordFacts): boolean =>
  !facts.confidential &&
  (hostedBy === 'group' || facts.projectVisibility === 'public') &&
  (facts.groupVisibility === 'public' ||
    (hostedBy === 'project' && !facts.groupRef && facts.groupVisibility === undefined));

const RAW_FACTS = 'raw visibility facts';

export interface BucketOptions {
  publicOnly?: boolean;
  ref?: Logger['ref'];
}

const WITHHELD: Logger['ref'] = (value) => loggableRef(value, 'other');

export const bucket = async <Raw, F extends Fields>(
  records: Raw[],
  bucketing: Bucketing<Raw, F>,
  classifier: Classifier,
  { publicOnly = false, ref = WITHHELD }: BucketOptions = {},
): Promise<Bucketed<Published<F, 'open'>, Published<F, 'redacted'>>> => {
  const publicBucket: Published<F, 'open'>[] = [];
  const privateBucket: Published<F, 'redacted'>[] = [];
  const redactions: Redaction[] = [];
  const facts = records.map(bucketing.facts);
  const verdicts = await classifier.classifyAll(bucketing.kind, facts);

  for (const [at, record] of records.entries()) {
    const { isPrivate, reason } = verdicts[at];

    if (!isPrivate && publicOnItsFace(bucketing.kind, facts[at])) {
      publicBucket.push({ ...bucketing.shared(record), ...bucketing.publish(record) } as Published<F, 'open'>);
      continue;
    }

    redactions.push({ subject: bucketing.subject(record, ref), reason: isPrivate ? reason : RAW_FACTS });
    if (!publicOnly) {
      privateBucket.push({ ...bucketing.shared(record), ...bucketing.redact(record) } as Published<F, 'redacted'>);
    }
  }

  return { publicBucket, privateBucket, redactions };
};
