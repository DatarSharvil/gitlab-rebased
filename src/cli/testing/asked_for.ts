import type { GitLabTransport, TokenAuth } from '../client';

interface AskedFor {
  readonly transport: GitLabTransport;
  readonly documents: string[];
  readonly urls: string[];
}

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
      rest: <T>(url: string, signal: AbortSignal, auth: TokenAuth): Promise<T> => {
        urls.push(url);
        return transport.rest<T>(url, signal, auth);
      },
    },
  };
};
