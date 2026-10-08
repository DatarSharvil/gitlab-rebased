import type { GitLabTransport, TokenAuth } from '../client';

export interface AskedFor {
  readonly transport: GitLabTransport;
  readonly documents: string[];
  readonly variables: Record<string, unknown>[];
  readonly urls: string[];
}

export const askedFor = (transport: GitLabTransport): AskedFor => {
  const documents: string[] = [];
  const variablesAsked: Record<string, unknown>[] = [];
  const urls: string[] = [];

  return {
    documents,
    variables: variablesAsked,
    urls,
    transport: {
      gql: <T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> => {
        documents.push(query);
        variablesAsked.push(variables);
        return transport.gql<T>(query, variables, signal);
      },
      rest: <T>(url: string, signal: AbortSignal, auth: TokenAuth): Promise<T> => {
        urls.push(url);
        return transport.rest<T>(url, signal, auth);
      },
    },
  };
};
