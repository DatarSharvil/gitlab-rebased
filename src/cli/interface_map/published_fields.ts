import { z } from 'zod';
import { PUBLISHED_SCHEMAS, type PublishedFile } from '../published_data';

/**
 * One set of records in one published file: what the records are, and the fields each of them
 * carries.
 *
 * Read off the schemas rather than off a run's output, because a run publishes what it happened to
 * find: an optional field no record carried, or a bucket nothing landed in, is a field missing from
 * the map rather than a bucket with nothing in it.
 */
export interface PublishedRecords {
  readonly file: PublishedFile;
  /** The property of the file the records sit under, or `undefined` where the file is one record. */
  readonly key?: string;
  /**
   * What the file calls the records: `issues`, `mergeRequests`, `users`. A file holding one flat
   * record — the capabilities, the reader's own profile — is named for itself. Both buckets of a
   * family share it, because a field means the same thing in either and is fetched the same way.
   */
  readonly collection: string;
  /** Which bucket these are, or `undefined` for a collection that is published in neither. */
  readonly bucket?: 'public' | 'private';
  readonly fields: readonly string[];
}

/** The key a declaration and a consumer are both looked up by: a field of one collection. */
export const fieldKey = (file: PublishedFile, collection: string, field: string): string =>
  `${file}.${collection}.${field}`;

/** The file a key names, read here so the key's shape is written and taken apart in one module. */
export const fileOf = (key: string): PublishedFile => key.split('.')[0] as PublishedFile;

/**
 * Records named the way the published schemas name them: `publicIssues` holds issues, and holds the
 * public bucket of them. A name with neither prefix is a collection published in neither bucket.
 */
const named = (key: string): Pick<PublishedRecords, 'collection' | 'bucket'> => {
  const split = /^(public|private)([A-Z]\w*)$/.exec(key);

  return split
    ? { collection: `${split[2][0].toLowerCase()}${split[2].slice(1)}`, bucket: split[1] as 'public' | 'private' }
    : { collection: key };
};

/**
 * Which bucket a union arm is, read off the flag the union discriminates on. Whatever zod hands
 * back rather than a type of zod's, because an arm and an element come back as the base every
 * schema extends and are only ever useful once one of zod's own classes has narrowed them.
 */
const arm = (option: unknown, discriminator: string): 'public' | 'private' => {
  const flag = option instanceof z.ZodObject ? option.shape[discriminator] : undefined;

  if (!(flag instanceof z.ZodLiteral)) {
    throw new Error(`A bucket is discriminated on ${discriminator}, which is not a literal on every arm`);
  }
  return flag.value === true ? 'private' : 'public';
};

/**
 * The records one property of a published file holds. Three shapes reach here and no others, which
 * `published_fields.test.ts` pins: an array of one record type, an array of a union discriminated
 * on the privacy flag, and a scalar belonging to the flat record the file itself is.
 *
 * A fourth shape throws rather than yielding nothing. A record type this cannot read is a set of
 * fields absent from the map, and the map is only worth what it is exhaustive about.
 */
const recordsIn = (file: PublishedFile, key: string, property: z.ZodType): PublishedRecords[] => {
  if (!(property instanceof z.ZodArray)) {
    return [];
  }

  const element: unknown = property.element;
  if (element instanceof z.ZodDiscriminatedUnion) {
    const discriminator = element.def.discriminator;

    return (
      element.options
        .map((option: unknown) => ({
          file,
          key,
          collection: key,
          bucket: arm(option, discriminator),
          fields: option instanceof z.ZodObject ? Object.keys(option.shape) : [],
        }))
        // The public bucket first, as a pair of named ones declares them. The graph's three unions do
        // not agree among themselves on which arm comes first, and the order a union was written in
        // is not something the map should carry.
        .sort((one, other) => (one.bucket === other.bucket ? 0 : one.bucket === 'public' ? -1 : 1))
    );
  }

  if (!(element instanceof z.ZodObject)) {
    throw new Error(`${file}.${key} holds records of a shape this reads no fields off`);
  }
  return [{ file, key, ...named(key), fields: Object.keys(element.shape) }];
};

/**
 * Every published field there is, one entry per set of records. The order is the schemas' own: a
 * file in the order `PUBLISHED_SCHEMAS` lists it, and a field in the order its schema declares it,
 * so the generated map moves only where a schema moved.
 *
 * Walked through zod's own accessors rather than a cast into its internals, so a version of zod
 * that rearranges itself fails to compile here rather than reading every schema as empty — which
 * would generate a map missing whatever it misread, and a map missing rows is what this exists to
 * prevent. A set of records with no fields is the same failure arriving at runtime, and throws.
 *
 * The schemas are a parameter so `published_fields.test.ts` can exhibit each shape this reads; the
 * gather has one set of them.
 */
export const publishedRecords = (schemas: Record<string, z.ZodType> = PUBLISHED_SCHEMAS): PublishedRecords[] =>
  Object.entries(schemas).flatMap(([name, schema]) => {
    const file = name as PublishedFile;

    if (!(schema instanceof z.ZodObject)) {
      throw new Error(`${file} is published against a schema this reads no fields off`);
    }

    const shape: Record<string, z.ZodType> = schema.shape;
    const held = Object.entries(shape).flatMap(([key, property]) => recordsIn(file, key, property));
    // A file of scalars is one record rather than a collection of them, so it stands as its own.
    // Taken from what the properties yielded rather than from the file's name, which keeps the two
    // shapes from having to be listed anywhere.
    const records = held.length > 0 ? held : [{ file, collection: file, fields: Object.keys(shape) }];

    for (const { collection, fields } of records) {
      if (fields.length === 0) throw new Error(`${file}.${collection} reads as records with no fields at all`);
    }
    return records;
  });
