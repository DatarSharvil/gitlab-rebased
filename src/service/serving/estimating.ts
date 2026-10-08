import { MERGE_REQUEST_VARIANTS } from '~/cli/merge_request/merge_request_variants';
import type { PublishedData } from '~/cli/published_data';
import { batchedByProject, ISSUE_BATCH } from '~/cli/run/batching';
import { itemised } from '~/web/projections/population';

export const requestsForAGraph = (report: PublishedData): number => {
  const mergeRequests = new Set(
    MERGE_REQUEST_VARIANTS.flatMap(({ file }) => itemised(report[file]).map(({ mrId }) => mrId)),
  );
  const issues = itemised(report.issues);

  return mergeRequests.size + issues.length + batchedByProject(issues, (issue) => issue.projectFullPath, ISSUE_BATCH).length; // biome-ignore format: one sum a line
};
