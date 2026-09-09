/** The two buckets a record family arrives in, one arm per family because each names its two differently. */
export type BucketPair<Public, Private> =
  | { publicMergeRequests: Public[]; privateMergeRequests: Private[] }
  | { publicIssues: Public[]; privateIssues: Private[] }
  | { publicEpics: Public[]; privateEpics: Private[] };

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
