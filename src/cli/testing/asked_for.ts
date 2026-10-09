import { around, type GitLabTransport } from '../client';

export interface AskedFor {
  readonly transport: GitLabTransport;
  readonly documents: string[];
  readonly variables: Record<string, unknown>[];
  readonly urls: string[];
}

export const askedFor = (transport: GitLabTransport): AskedFor => {
  const documents: string[] = [];
  const variables: Record<string, unknown>[] = [];
  const urls: string[] = [];

  return {
    documents,
    variables,
    urls,
    transport: around(transport, (send, signal, request) => {
      if ('gql' in request) {
        documents.push(request.gql);
        variables.push(request.variables);
      } else {
        urls.push(request.rest);
      }
      return send(signal);
    }),
  };
};
