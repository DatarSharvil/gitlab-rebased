import { z } from 'zod';
import { PUBLISHED_SCHEMAS, type PublishedFile } from '../published_data';

export interface PublishedRecords {
  readonly file: PublishedFile;
  readonly key?: string;
  readonly collection: string;
  readonly bucket?: 'public' | 'private';
  readonly fields: readonly string[];
}

export const fieldKey = (file: PublishedFile, collection: string, field: string): string =>
  `${file}.${collection}.${field}`;

export const fileOf = (key: string): PublishedFile => key.split('.')[0] as PublishedFile;

const named = (key: string): Pick<PublishedRecords, 'collection' | 'bucket'> => {
  const split = /^(public|private)([A-Z]\w*)$/.exec(key);

  return split
    ? { collection: `${split[2][0].toLowerCase()}${split[2].slice(1)}`, bucket: split[1] as 'public' | 'private' }
    : { collection: key };
};

const arm = (option: unknown, discriminator: string): 'public' | 'private' => {
  const flag = option instanceof z.ZodObject ? option.shape[discriminator] : undefined;

  if (!(flag instanceof z.ZodLiteral)) {
    throw new Error(`A bucket is discriminated on ${discriminator}, which is not a literal on every arm`);
  }
  return flag.value === true ? 'private' : 'public';
};

const recordsIn = (file: PublishedFile, key: string, property: z.ZodType): PublishedRecords[] => {
  if (!(property instanceof z.ZodArray)) {
    return [];
  }

  const element: unknown = property.element;
  if (element instanceof z.ZodDiscriminatedUnion) {
    const discriminator = element.def.discriminator;

    return element.options
      .map((option: unknown) => ({
        file,
        key,
        collection: key,
        bucket: arm(option, discriminator),
        fields: option instanceof z.ZodObject ? Object.keys(option.shape) : [],
      }))
      .sort((one, other) => (one.bucket === other.bucket ? 0 : one.bucket === 'public' ? -1 : 1));
  }

  if (!(element instanceof z.ZodObject)) {
    throw new Error(`${file}.${key} holds records of a shape this reads no fields off`);
  }
  return [{ file, key, ...named(key), fields: Object.keys(element.shape) }];
};

export const publishedRecords = (schemas: Record<string, z.ZodType> = PUBLISHED_SCHEMAS): PublishedRecords[] =>
  Object.entries(schemas).flatMap(([name, schema]) => {
    const file = name as PublishedFile;

    if (!(schema instanceof z.ZodObject)) {
      throw new Error(`${file} is published against a schema this reads no fields off`);
    }

    const shape: Record<string, z.ZodType> = schema.shape;
    const held = Object.entries(shape).flatMap(([key, property]) => recordsIn(file, key, property));
    const records = held.length > 0 ? held : [{ file, collection: file, fields: Object.keys(shape) }];

    for (const { collection, fields } of records) {
      if (fields.length === 0) throw new Error(`${file}.${collection} reads as records with no fields at all`);
    }
    return records;
  });
