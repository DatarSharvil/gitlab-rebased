import type { z } from 'zod';
import { runCapabilitiesSchema } from '~/shared/capabilities';
import { epicsSchema } from './epics/epics_etl';
import { issuesSchema } from './issues/issue_etl';
import { mergeRequestsSchema } from './merge_request/merge_request_etl';
import { gitLabNetworkSchema } from './network_graph/network_graph_etl';
import { userDetailsOutputSchema } from './user_info/user_details_etl';
import { userInfoSchema } from './user_info/user_etl';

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

export const reportFrom = (sets: Iterable<readonly [string, unknown]>): PublishedData | undefined => {
  const held = new Map(sets);

  if (PUBLISHED_FILES.some((file) => !held.has(file))) return undefined;
  return Object.fromEntries(PUBLISHED_FILES.map((file) => [file, held.get(file)])) as PublishedData;
};

export const setsMissingFrom = (sets: Iterable<readonly [string, unknown]>): PublishedFile[] => {
  const held = new Map(sets);

  return PUBLISHED_FILES.filter((file) => !held.has(file));
};

export const THE_GRAPH = 'network_graph' satisfies PublishedFile;

export const WITHOUT_THE_GRAPH = PUBLISHED_FILES.filter((file) => file !== THE_GRAPH);

export const NO_GRAPH: PublishedData[typeof THE_GRAPH] = { epics: [], issues: [], mergeRequests: [] };
