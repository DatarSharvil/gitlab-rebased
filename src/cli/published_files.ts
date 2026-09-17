import type { z } from 'zod';
import { runCapabilitiesSchema } from '~/shared/capabilities';
import { epicsSchema } from './epics/epics_etl';
import { issuesSchema } from './issues/issue_etl';
import { mergeRequestsSchema } from './merge_request/merge_request_etl';
import { gitLabNetworkSchema } from './network_graph/network_graph_etl';
import { userDetailsOutputSchema } from './user_info/user_details_etl';
import { userInfoSchema } from './user_info/user_etl';

// What a report is made of, apart from the gate that reads one and the disk it reads from. Apart
// because a browser gather has neither and still has to name the sets a run collects: the list and
// the reader in one module put `node:fs` in the bundle of a page that only counts them.
// `published_data.ts` re-exports all of this, so nothing on the CLI's side had to learn the split.

/** The CLI parses on the way out and the build on the way in, so the two ends cannot drift into separate lists. */
export const PUBLISHED_SCHEMAS = {
  run_capabilities: runCapabilitiesSchema,
  user_info: userInfoSchema,
  epics: epicsSchema,
  issues: issuesSchema,
  assigned_merge_requests: mergeRequestsSchema,
  reviewed_merge_requests: mergeRequestsSchema,
  authored_merge_requests: mergeRequestsSchema,
  network_graph: gitLabNetworkSchema,
  user_details: userDetailsOutputSchema,
} satisfies Record<string, z.ZodType>;

export type PublishedFile = keyof typeof PUBLISHED_SCHEMAS;

export const PUBLISHED_FILES = Object.keys(PUBLISHED_SCHEMAS) as PublishedFile[];

export type PublishedData = {
  [File in PublishedFile]: z.infer<(typeof PUBLISHED_SCHEMAS)[File]>;
};
