import type { PublishedData } from '~/cli/published_files';
import { fields } from './fields';

export type MergeRequestBuckets<Public, Private = Public> = {
  publicMergeRequests: Public[];
  privateMergeRequests: Private[];
};
export type IssueBuckets<Public, Private = Public> = { publicIssues: Public[]; privateIssues: Private[] };
export type EpicBuckets<Public, Private = Public> = { publicEpics: Public[]; privateEpics: Private[] };
export type ContributionBuckets<Public, Private = Public> = {
  publicContributions: Public[];
  privateContributions: Private[];
};

export type AwardBuckets<Public, Private = Public> = { publicAwards: Public[]; privateAwards: Private[] };

export type BucketPair<Public, Private> =
  | MergeRequestBuckets<Public, Private>
  | IssueBuckets<Public, Private>
  | EpicBuckets<Public, Private>
  | ContributionBuckets<Public, Private>
  | AwardBuckets<Public, Private>;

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
  if ('publicContributions' in family) {
    return [family.publicContributions, family.privateContributions];
  }
  if ('publicAwards' in family) {
    return [family.publicAwards, family.privateAwards];
  }
  return [family.publicEpics, family.privateEpics];
};

export const population = <Public, Private>(family: BucketPair<Public, Private> | undefined): (Public | Private)[] => {
  const [publicRecords, privateRecords] = buckets(family);
  return [...publicRecords, ...privateRecords];
};

export const itemised = <Public, Private>(family: BucketPair<Public, Private> | undefined): Public[] => {
  const [publicRecords] = buckets(family);
  return [...publicRecords];
};

export type Marked<Public, Private> = (Public & { private: false }) | (Private & { private: true });

export const marked = <Public, Private>(family: BucketPair<Public, Private> | undefined): Marked<Public, Private>[] => {
  const [publicRecords, privateRecords] = buckets(family);
  return [
    ...publicRecords.map((record) => ({ ...record, private: false as const })),
    ...privateRecords.map((record) => ({ ...record, private: true as const })),
  ];
};

export const withheld = <Public, Private>(family: BucketPair<Public, Private> | undefined): number =>
  buckets(family)[1].length;

export const kept = <Public, Private>(
  family: BucketPair<Public, Private>,
  keep: (record: Public | Private) => boolean,
): BucketPair<Public, Private> =>
  Object.fromEntries(
    Object.entries<(Public | Private)[]>(family).map(([bucket, records]) => [bucket, records.filter(keep)]),
  ) as BucketPair<Public, Private>;

type FamilyReading<Public, Private, Shared extends keyof Public & keyof Private, PublicOnly extends keyof Public> = {
  shared: Shared[];
  publicOnly?: PublicOnly[];
};

const publicKeys = <Public, Private, Shared extends keyof Public & keyof Private, PublicOnly extends keyof Public>(
  reading: FamilyReading<Public, Private, Shared, PublicOnly>,
): (Shared | PublicOnly)[] => [...reading.shared, ...(reading.publicOnly ?? [])];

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

export const awardFields = <
  Public,
  Private,
  Shared extends keyof Public & keyof Private,
  PublicOnly extends Exclude<keyof Public, Shared> = never,
>(
  family: AwardBuckets<Public, Private>,
  reading: FamilyReading<Public, Private, Shared, PublicOnly>,
): AwardBuckets<Pick<Public, Shared | PublicOnly>, Pick<Private, Shared>> => ({
  publicAwards: fields(family.publicAwards, ...publicKeys(reading)),
  privateAwards: fields(family.privateAwards, ...reading.shared),
});

export const awardsOf = ({ run_capabilities, awards }: PublishedData) =>
  run_capabilities.achievements ? awards : undefined;

type PublicContribution = NonNullable<PublishedData['contributions']>['publicContributions'][number];

export const contributionsOf = <PublicOnly extends Exclude<keyof PublicContribution, 'createdAt' | 'action'> = never>(
  { run_capabilities, contributions }: PublishedData,
  publicOnly: readonly PublicOnly[] = [],
) =>
  run_capabilities.activityEvents && contributions
    ? {
        publicContributions: fields<PublicContribution, 'createdAt' | 'action' | PublicOnly>(
          contributions.publicContributions,
          'createdAt',
          'action',
          ...publicOnly,
        ),
        privateContributions: fields(contributions.privateContributions, 'createdAt', 'action'),
      }
    : undefined;
