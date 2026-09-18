/** A job log on a public fork is published, so nothing here prints an identifier or the server's raw bytes. */
import { analyzeDocument, ClientError } from 'graphql-request';

interface GraphQLErrorDetail {
  message: string;
  extensions: Record<string, unknown>;
}

export class ApiRequestError extends Error {
  readonly status: number | undefined;
  readonly retryAfterMs: number | undefined;
  readonly graphQLErrors: GraphQLErrorDetail[];

  constructor(
    message: string,
    options: { status?: number; retryAfterMs?: number; graphQLErrors?: GraphQLErrorDetail[] } = {},
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = options.status;
    this.retryAfterMs = options.retryAfterMs;
    this.graphQLErrors = options.graphQLErrors ?? [];
  }
}

// GitLab.com's rate-limit window is 60 seconds, so a longer Retry-After is not the server asking.
const RETRY_AFTER_CAP_MS = 60_000;

const retryAfterMs = (headers: Headers): number | undefined => {
  const seconds = Number(headers.get('retry-after'));
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return undefined;
  }
  return Math.min(seconds * 1000, RETRY_AFTER_CAP_MS);
};

/** C0, DEL and C1: a newline forges an `errorChain` line, and C1's `\u009b` opens an escape with no `ESC`. */
const printable = (value: string): string => value.replace(/\p{Cc}/gu, ' ');

// An allowlist, not a serialisation: `extensions` is a free-form map the server fills.
const extensionSummary = (extensions: Record<string, unknown>): string => {
  const text = (key: string): string => {
    const value = extensions[key];
    return typeof value === 'string' ? printable(value) : '';
  };

  const field = [text('typeName'), text('fieldName')].filter((part) => part !== '').join('.');
  const summary = [text('code'), field].filter((part) => part !== '').join(' ');

  return summary === '' ? '' : ` [${summary}]`;
};

// Uncapped: the length depends on our own query's field count, never on the data.
const graphQLErrorMessage = (errors: GraphQLErrorDetail[], status: number): string =>
  errors.length === 0
    ? `GraphQL Error (Code: ${status})`
    : errors.map((error) => `${printable(error.message)}${extensionSummary(error.extensions)}`).join('; ');

const graphQLFailure = (error: unknown): unknown => {
  if (!(error instanceof ClientError)) {
    return error;
  }

  const graphQLErrors = (error.response.errors ?? []).map((graphQLError) => ({
    message: String(graphQLError.message),
    extensions: { ...graphQLError.extensions },
  }));

  // No `cause`: `ClientError.message` is the whole response serialised, `data` and `body` beside `errors`.
  return new ApiRequestError(graphQLErrorMessage(graphQLErrors, error.response.status), {
    status: error.response.status,
    retryAfterMs: retryAfterMs(error.response.headers),
    graphQLErrors,
  });
};

/** A REST error body names the parameter, not the value: measured on 401/403/404 and a 400 handed `<script>`. */
const MAX_ERROR_BODY_BYTES = 4096;
const MAX_LINE_CHARS = 500;

const restErrorSummary = (body: unknown): string => {
  const text = (key: string): string => {
    const value = (body as Record<string, unknown> | null)?.[key];
    return typeof value === 'string' ? printable(value) : '';
  };

  // `error` is a code beside `error_description`, but the whole sentence on a bad parameter — never twice.
  const detail = text('error_description') || text('message') || text('error');
  const code = text('error');
  const line = `${detail}${code !== '' && code !== detail ? ` [${code}]` : ''}`;

  // By code point, not UTF-16 unit: a surrogate pair cut in half reaches the log as a replacement character.
  return detail === '' ? '' : [...line].slice(0, MAX_LINE_CHARS).join('');
};

const errorDetail = async (response: Response): Promise<string> => {
  if (!(response.headers.get('content-type') ?? '').includes('application/json')) {
    return '';
  }

  // Required, not merely honoured: absent, there is no bound to read before buffering.
  const declared = response.headers.get('content-length');
  if (declared === null || !(Number(declared) <= MAX_ERROR_BODY_BYTES)) {
    return '';
  }

  const body: unknown = await response.json().catch(() => undefined);
  return restErrorSummary(body);
};

const restFailure = async (response: Response): Promise<ApiRequestError> => {
  const detail = await errorDetail(response);
  const status = [String(response.status), response.statusText].filter((part) => part !== '').join(' ');

  return new ApiRequestError(`${status}${detail === '' ? '' : ` — ${detail}`}`, {
    status: response.status,
    retryAfterMs: retryAfterMs(response.headers),
  });
};

const gqlLabel = (graphqlQuery: string): string => {
  const { operationName, isMutation } = analyzeDocument(graphqlQuery);
  // The client replays a request that never got a response, and only a read is safe to replay.
  if (isMutation) {
    throw new Error(
      `${operationName ?? 'This document'} is a mutation, and every request this client sends is retried`,
    );
  }
  return operationName === undefined ? 'GQL' : `GQL (${operationName})`;
};

/** Templates, so a label names the route and the project or group path in the URL stays out of the log. */
const REST_ROUTES = [
  '/user',
  '/personal_access_tokens/self',
  '/groups/:group',
  '/projects/:project',
  '/projects/:project/issues/:issue/links',
  '/projects/:project/merge_requests/:mergeRequest/related_issues',
];

/** Doorkeeper's route rather than the API's, so it sits outside the version prefix the rest are found by. */
const OAUTH_TOKEN_INFO = '/oauth/token/info';

const segmentsOf = (path: string): string[] => path.split('/').filter((segment) => segment !== '');

// Whole-template matching fails closed: a group named `self` cannot reach the log by resembling a route word.
const restRoute = (url: string): string => {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return 'REST';
  }

  if (pathname.endsWith(OAUTH_TOKEN_INFO)) {
    return `REST ${OAUTH_TOKEN_INFO}`;
  }

  // Self-managed instances live under a subpath, so the version prefix is found rather than assumed.
  const api = pathname.indexOf('/api/v4/');
  if (api === -1) {
    return 'REST';
  }
  const requested = segmentsOf(pathname.slice(api + '/api/v4'.length));

  const matched = REST_ROUTES.find((route) => {
    const template = segmentsOf(route);
    return (
      template.length === requested.length &&
      template.every((segment, index) => segment.startsWith(':') || segment === requested[index])
    );
  });

  return matched === undefined ? 'REST' : `REST ${matched}`;
};

export const requestLabel = (request: { gql: string } | { rest: string }): string =>
  'gql' in request ? gqlLabel(request.gql) : restRoute(request.rest);

export const requestFailure = async (failed: { gql: unknown } | { rest: Response }): Promise<unknown> =>
  'gql' in failed ? graphQLFailure(failed.gql) : restFailure(failed.rest);
