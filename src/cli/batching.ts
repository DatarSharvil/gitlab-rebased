import { CONNECTION_PAGE } from './client';

/**
 * How many of a project's issues one request asks about. Tied to the page, because the two used to
 * be equal by coincidence: a batch of a hundred iids against a page that holds a hundred is a
 * request with no headroom at all, and one more iid would have come back a record short with
 * nothing said. Neither number can move without the other now, and the `pageInfo` every query
 * asking this way selects reports it if the instance's page turns out not to be this one.
 */
export const ISSUE_BATCH = CONNECTION_PAGE;

/**
 * What cannot be asked this way, and why the list is not derivable.
 *
 * A handful of fields are resolved a fixed number of times per document — GitLab's
 * `FieldCallCount` — and asking after a page of records calls the field once per record. The
 * instance answers the first call and returns an error for every one after it, so a query that
 * batches one of these is refused in production and answered in full by any double that does not
 * know about it. #161 is the one that shipped.
 *
 * The limit is a resolver's and appears nowhere in the schema, so introspection cannot be asked:
 * each line below is a measurement against a real instance. It is also per type and field rather
 * than per field name.
 *
 * | field | records per document | checked |
 * | --- | --- | --- |
 * | `Issue.relatedMergeRequests` | 1 | gitlab.com, 2026-09-15 |
 * | `MergeRequest.linkedWorkItems` | 1 | gitlab.com, 2026-09-14 (#157) |
 * | `Issue.linkedWorkItems` | a page | in use since #151 |
 * | `Issue.epic`, `Issue.notes` | a page | in use since #154, #155 |
 *
 * `src/cli/testing/gitlab_double.ts` holds the same facts as behaviour, so a batch that ignores one
 * fails the suite rather than the fork.
 */

/** A list cut into the requests it takes, at whatever the query asking is bounded by. */
export const inBatches = <TRecord>(records: readonly TRecord[], size: number): TRecord[][] => {
  const batches: TRecord[][] = [];
  for (let index = 0; index < records.length; index += size) {
    batches.push(records.slice(index, index + size));
  }
  return batches;
};

/**
 * The requests a set of records takes when the thing that answers for them is their project: one
 * project each, and never more records than the connection answering can hold.
 *
 * Three of the four queries that ask a project about its issues by iid are cut here; the fourth
 * groups by project id, because it is what resolves the path.
 */
export const batchedByProject = <TRecord>(
  records: Iterable<TRecord>,
  projectFullPathOf: (record: TRecord) => string,
  size: number,
): { projectFullPath: string; batch: TRecord[] }[] => {
  const byProject = new Map<string, TRecord[]>();
  for (const record of records) {
    const projectFullPath = projectFullPathOf(record);
    const held = byProject.get(projectFullPath);
    if (held) {
      held.push(record);
    } else {
      byProject.set(projectFullPath, [record]);
    }
  }

  return [...byProject].flatMap(([projectFullPath, projectRecords]) =>
    inBatches(projectRecords, size).map((batch) => ({ projectFullPath, batch })),
  );
};
