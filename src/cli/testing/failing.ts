import { analyzeDocument } from 'graphql-request';
import { around, type GitLabTransport } from '../client';
import { ApiRequestError } from '../run/request_failure';
import { operationsIn } from './asked_for';
import { PAGE_SIZE } from './connections';
import { timeoutErrors } from './graphql_responses';

type Variables = Record<string, unknown>;

export const everyRequest = (answer: () => Promise<never>): GitLabTransport => ({
  gql: answer,
  envelope: answer,
  rest: answer,
});

export const NEVER_ANSWERING = everyRequest(() => new Promise(() => undefined));

export const failing = (transport: GitLabTransport, failure: (operation: string, variables: Variables) => unknown) =>
  around(transport, (send, signal, request) => {
    const failed = operationsIn(request).map(({ query, variables }) => failure(analyzeDocument(query).operationName ?? '', variables)).find((answer) => answer !== undefined); // biome-ignore format: one failure a line
    return failed === undefined ? send(signal) : Promise.reject(failed);
  });

export type Slow = (operation: string, variables: Variables) => boolean;

export const timingOut = (transport: GitLabTransport, slow: Slow): GitLabTransport =>
  failing(transport, (operation, variables) => {
    if (!slow(operation, variables)) return undefined;
    const errors = timeoutErrors(operation).map(({ message }) => ({ message, extensions: {} }));
    return new ApiRequestError(errors.map(({ message }) => message).join('; '), { status: 200, graphQLErrors: errors });
  });

const NUMBERED = /\d$/;

export const batchesOver =
  (most: number): Slow =>
  (_, variables) =>
    Object.keys(variables).filter((name) => NUMBERED.test(name)).length > most ||
    Object.values(variables).some((value) => Array.isArray(value) && value.length > most);

/** One record's connection, asked for by a batch at a whole page and walked by a query of its own. */
export interface Walked {
  readonly batched: string;
  readonly paged: string;
}

export const MERGE_REQUEST_PIPELINES: Walked = { batched: 'GetMRActivity', paged: 'MRPipelines' };

export const ISSUE_COMMENTS: Walked = { batched: 'IssueNotes', paged: 'IssueComments' };

interface InProject {
  readonly project: { readonly fullPath: string };
  readonly iid: string;
}

export const slowRecord =
  ({ project, iid }: InProject, most: number, { batched, paged }: Walked): Slow =>
  (operation, { fullPath, iid: asked, iids, first = PAGE_SIZE }) =>
    fullPath === project.fullPath &&
    ((operation === batched && Array.isArray(iids) && iids.includes(iid)) ||
      (operation === paged && asked === iid && Number(first) > most));
