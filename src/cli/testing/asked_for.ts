import { around, type GitLabRequest, type GitLabTransport, type Operation } from '../client';

export interface AskedFor {
  readonly transport: GitLabTransport;
  readonly documents: string[];
  readonly variables: Record<string, unknown>[];
  readonly urls: string[];
}

export const operationsIn = (request: GitLabRequest): readonly Operation[] => {
  if ('gql' in request) return [{ query: request.gql, variables: request.variables }];
  return 'envelope' in request ? request.envelope : [];
};

export const askedFor = (transport: GitLabTransport): AskedFor => {
  const documents: string[] = [];
  const variables: Record<string, unknown>[] = [];
  const urls: string[] = [];

  return {
    documents,
    variables,
    urls,
    transport: around(transport, (send, signal, request) => {
      if ('rest' in request) urls.push(request.rest);
      for (const operation of operationsIn(request)) {
        documents.push(operation.query);
        variables.push(operation.variables);
      }
      return send(signal);
    }),
  };
};
