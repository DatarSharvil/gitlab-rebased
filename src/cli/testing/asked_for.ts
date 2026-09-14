import type { GitLabTransport } from '../client';

export interface AskedFor {
  readonly transport: GitLabTransport;
  /** Every GraphQL document the run sent, in the order it went out, duplicates and all. */
  readonly documents: string[];
  /** And every REST URL, the same way. */
  readonly urls: string[];
}

/**
 * The same transport, with what it was asked for written down on the way past.
 *
 * Duplicates kept, which is the whole of what this is for: a run that asks for one thing twice
 * answers identically to one that asks once, so nothing the answers say can tell them apart.
 */
export const askedFor = (transport: GitLabTransport): AskedFor => {
  const documents: string[] = [];
  const urls: string[] = [];

  return {
    documents,
    urls,
    transport: {
      gql: <T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> => {
        documents.push(query);
        return transport.gql<T>(query, variables, signal);
      },
      rest: <T>(url: string, signal: AbortSignal): Promise<T> => {
        urls.push(url);
        return transport.rest<T>(url, signal);
      },
    },
  };
};
