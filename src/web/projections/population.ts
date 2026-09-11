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
 * The keys of one reading, split by which bucket declares them. `shared` is projected onto both
 * arms; `publicOnly` onto the public arm alone, because a projection reaching a public-only field
 * on the private one would give that bucket a key its schema never had.
 *
 * Most islands need both halves at once: a figure over private work as well, and a title beside it.
 */
export type FamilyReading<
  Public,
  Private,
  Shared extends keyof Public & keyof Private,
  PublicOnly extends keyof Public,
> = {
  shared: Shared[];
  publicOnly?: PublicOnly[];
};

/** The public arm carries both key lists, so nothing further down needs to know which was which. */
const publicKeys = <Public, Private, Shared extends keyof Public & keyof Private, PublicOnly extends keyof Public>(
  reading: FamilyReading<Public, Private, Shared, PublicOnly>,
): (Shared | PublicOnly)[] => [...reading.shared, ...(reading.publicOnly ?? [])];

/**
 * The reading projected over both buckets of a family, keeping the pair shape the two readings
 * above take. One function per family, because each names its two buckets differently.
 */
export const mergeRequestFields = <
  Public,
  Private,
  Shared extends keyof Public & keyof Private,
  PublicOnly extends Exclude<keyof Public, Shared> = never,
>(
  family: MergeRequestBuckets<Public, Private>,
  reading: FamilyReading<Public, Private, Shared, PublicOnly>,
): MergeRequestBuckets<Pick<Public, Shared | PublicOnly>, Pick<Private, Shared>> => ({
  publicMergeRequests: fields(family.publicMergeRequests, ...publicKeys(reading)),
  privateMergeRequests: fields(family.privateMergeRequests, ...reading.shared),
});

export const issueFields = <
  Public,
  Private,
  Shared extends keyof Public & keyof Private,
  PublicOnly extends Exclude<keyof Public, Shared> = never,
>(
  family: IssueBuckets<Public, Private>,
  reading: FamilyReading<Public, Private, Shared, PublicOnly>,
): IssueBuckets<Pick<Public, Shared | PublicOnly>, Pick<Private, Shared>> => ({
  publicIssues: fields(family.publicIssues, ...publicKeys(reading)),
  privateIssues: fields(family.privateIssues, ...reading.shared),
});

export const epicFields = <
  Public,
  Private,
  Shared extends keyof Public & keyof Private,
  PublicOnly extends Exclude<keyof Public, Shared> = never,
>(
  family: EpicBuckets<Public, Private>,
  reading: FamilyReading<Public, Private, Shared, PublicOnly>,
): EpicBuckets<Pick<Public, Shared | PublicOnly>, Pick<Private, Shared>> => ({
  publicEpics: fields(family.publicEpics, ...publicKeys(reading)),
  privateEpics: fields(family.privateEpics, ...reading.shared),
});
