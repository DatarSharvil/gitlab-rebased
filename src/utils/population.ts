import { fields } from './fields';

/**
 * The two buckets of a family, over whatever record type reaches a reader: the published schemas
 * for a whole bucket, a projection of them where a component reads a few fields. The two arms
 * default to one type because a projection down to fields both records declare collapses them.
 */
export type MergeRequestBuckets<Public, Private = Public> = {
  publicMergeRequests: Public[];
  privateMergeRequests: Private[];
};
export type IssueBuckets<Public, Private = Public> = { publicIssues: Public[]; privateIssues: Private[] };
export type EpicBuckets<Public, Private = Public> = { publicEpics: Public[]; privateEpics: Private[] };

/** The two buckets a record family arrives in, one arm per family because each names its two differently. */
export type BucketPair<Public, Private> =
  MergeRequestBuckets<Public, Private> | IssueBuckets<Public, Private> | EpicBuckets<Public, Private>;

const buckets = <Public, Private>(family: BucketPair<Public, Private> | undefined): [Public[], Private[]] => {
  if (!family) {
    return [[], []];
  }
  if ('publicMergeRequests' in family) {
    return [family.publicMergeRequests, family.privateMergeRequests];
  }
  if ('publicIssues' in family) {
    return [family.publicIssues, family.privateIssues];
  }
  return [family.publicEpics, family.privateEpics];
};

/**
 * Every record the run's token could see, the private ones included, which is the population a
 * private aggregate is a figure over. The element type is the union of the two record schemas, so
 * private content stays out of reach: a private record has no title, and asking a population for
 * one is a type error rather than a review comment.
 */
export const population = <Public, Private>(family: BucketPair<Public, Private> | undefined): (Public | Private)[] => {
  const [publicRecords, privateRecords] = buckets(family);
  return [...publicRecords, ...privateRecords];
};

/** The records that may be itemised, which is the public bucket and no route to the other one. */
export const itemised = <Public, Private>(family: BucketPair<Public, Private> | undefined): Public[] => {
  const [publicRecords] = buckets(family);
  // A copy, as `population` returns, so a caller sorting the records cannot reorder the props.
  return [...publicRecords];
};

/**
 * The same projection over both buckets of a family, keeping the pair shape the two readings above
 * take. One function per family, because each names its two buckets differently, and each takes
 * only a key both its records declare: a projection reaching a public-only field would give the
 * private bucket a key its schema never had.
 */
export const mergeRequestFields = <Public, Private, Key extends keyof Public & keyof Private>(
  family: MergeRequestBuckets<Public, Private>,
  ...keys: Key[]
): MergeRequestBuckets<Pick<Public, Key>, Pick<Private, Key>> => ({
  publicMergeRequests: fields(family.publicMergeRequests, ...keys),
  privateMergeRequests: fields(family.privateMergeRequests, ...keys),
});

export const issueFields = <Public, Private, Key extends keyof Public & keyof Private>(
  family: IssueBuckets<Public, Private>,
  ...keys: Key[]
): IssueBuckets<Pick<Public, Key>, Pick<Private, Key>> => ({
  publicIssues: fields(family.publicIssues, ...keys),
  privateIssues: fields(family.privateIssues, ...keys),
});

export const epicFields = <Public, Private, Key extends keyof Public & keyof Private>(
  family: EpicBuckets<Public, Private>,
  ...keys: Key[]
): EpicBuckets<Pick<Public, Key>, Pick<Private, Key>> => ({
  publicEpics: fields(family.publicEpics, ...keys),
  privateEpics: fields(family.privateEpics, ...keys),
});
