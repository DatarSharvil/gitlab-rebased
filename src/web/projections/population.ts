import { fields } from './fields';

// The two arms default to one type: a projection down to fields both records declare collapses them.
export type MergeRequestBuckets<Public, Private = Public> = {
  publicMergeRequests: Public[];
  privateMergeRequests: Private[];
};
export type IssueBuckets<Public, Private = Public> = { publicIssues: Public[]; privateIssues: Private[] };
export type EpicBuckets<Public, Private = Public> = { publicEpics: Public[]; privateEpics: Private[] };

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

// The element type is the union of both schemas, so asking a population for a title is a type error.
export const population = <Public, Private>(family: BucketPair<Public, Private> | undefined): (Public | Private)[] => {
  const [publicRecords, privateRecords] = buckets(family);
  return [...publicRecords, ...privateRecords];
};

// The public bucket alone and no route to the other: the only bucket content may be read from.
export const itemised = <Public, Private>(family: BucketPair<Public, Private> | undefined): Public[] => {
  const [publicRecords] = buckets(family);
  // A copy, as `population` returns, so a caller sorting the records cannot reorder the props.
  return [...publicRecords];
};

export type FamilyReading<
  Public,
  Private,
  Shared extends keyof Public & keyof Private,
  PublicOnly extends keyof Public,
> = {
  shared: Shared[];
  // Public arm alone: projecting one of these onto the private arm gives it a key its schema never had.
  publicOnly?: PublicOnly[];
};

const publicKeys = <Public, Private, Shared extends keyof Public & keyof Private, PublicOnly extends keyof Public>(
  reading: FamilyReading<Public, Private, Shared, PublicOnly>,
): (Shared | PublicOnly)[] => [...reading.shared, ...(reading.publicOnly ?? [])];

// One function per family, because each names its two buckets differently.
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
