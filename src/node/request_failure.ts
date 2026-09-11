/**
 * The two strings a caller prints about a failed request — the name of the request, and the
 * description of the failure — and nothing that sends one. A job log on a public fork is
 * published, so a route template keeps identifiers out of the first, and the second is capped
 * and stripped of control codes before the server's own words reach it.
 */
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

/**
 * Every string below is the server's, and it is printed to a terminal and to a job log a public
 * fork publishes. A newline forges a `caused by:` line in `errorChain`'s output and an escape
 * sequence is executed by whatever renders it, so control codes are replaced rather than trusted.
 * `\p{Cc}` is exactly C0, DEL and C1 — the last of which carries `\u009b`, a single character that
 * opens an escape sequence without needing an `ESC` before it.
 */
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

// Uncapped, so the length depends on our own query's field count and never on the data, and an
// instance missing three fields names all three at once instead of one per run.
const graphQLErrorMessage = (errors: GraphQLErrorDetail[], status: number): string =>
  errors.length === 0
    ? `GraphQL Error (Code: ${status})`
    : errors.map((error) => `${printable(error.message)}${extensionSummary(error.extensions)}`).join('; ');

/**
 * `ClientError.message` is the whole GraphQL response serialised — `data` and `body` beside
 * `errors` — and every consumer of a failed request prints it. So the message is rebuilt from
 * `errors[]` alone and the `ClientError` is not kept as `cause`, which would print it anyway.
 */
const graphQLFailure = (error: unknown): unknown => {
  if (!(error instanceof ClientError)) {
    return error;
  }

  const graphQLErrors = (error.response.errors ?? []).map((graphQLError) => ({
    message: String(graphQLError.message),
    extensions: { ...graphQLError.extensions },
  }));

  return new ApiRequestError(graphQLErrorMessage(graphQLErrors, error.response.status), {
    status: error.response.status,
    retryAfterMs: retryAfterMs(error.response.headers),
    graphQLErrors,
  });
};

/**
 * A GraphQL error body is dropped because `data` rides beside `errors` and carries the records. A
 * REST GET error body has no `data`: it is a small diagnostic naming the parameter or the
 * permission, and it does not echo the value — measured on 401/403/404, and on a 400 handed
 * `<script>alert(1)</script>`, which answered `updated_after is invalid`. Kept, and still an
 * allowlist rather than a serialisation, on the same grounds as `extensionSummary`.
 */
const MAX_ERROR_BODY_BYTES = 4096;
const MAX_LINE_CHARS = 500;

const restErrorSummary = (body: unknown): string => {
  const text = (key: string): string => {
    const value = (body as Record<string, unknown> | null)?.[key];
    return typeof value === 'string' ? printable(value) : '';
  };

  // `error` is a code beside `error_description` on a granular refusal and the whole sentence on a
  // bad parameter, so it is both the last resort for the detail and the code — never twice.
  const detail = text('error_description') || text('message') || text('error');
  const code = text('error');
  const line = `${detail}${code !== '' && code !== detail ? ` [${code}]` : ''}`;

  // Capped once, assembled, and by code point rather than by UTF-16 unit. `MAX_ERROR_BODY_BYTES`
  // bounds the read and this bounds the line; capping the parts one at a time bounds it at a number
  // that is none of them, and cutting a surrogate pair in half leaves a lone surrogate, which is
  // ill-formed and reaches the log as a replacement character.
  return detail === '' ? '' : [...line].slice(0, MAX_LINE_CHARS).join('');
};

const errorDetail = async (response: Response): Promise<string> => {
  if (!(response.headers.get('content-type') ?? '').includes('application/json')) {
    return '';
  }

  // Required, not merely honoured: absent, there is no bound to read before buffering, and a
  // chunked error page from a proxy in front of a self-managed instance is exactly that case.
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

// Names the failing request out of our own query text, which is the diagnostic the response
// dump used to supply incidentally. It refuses a mutation on the way past, because the client
// replays a request that never got a response and only a read is safe to replay twice.
const gqlLabel = (graphqlQuery: string): string => {
  const { operationName, isMutation } = analyzeDocument(graphqlQuery);
  if (isMutation) {
    throw new Error(
      `${operationName ?? 'This document'} is a mutation, and every request this client sends is retried`,
    );
  }
  return operationName === undefined ? 'GQL' : `GQL (${operationName})`;
};

/**
 * Route templates, matched whole. Every REST URL the CLI builds embeds a project or group path,
 * and `loggableRef` withholds one under CI, where the job log is not the developer's own — so the
 * label names the route and the ids stay out. Same line the GraphQL half draws: `gqlLabel` names
 * the operation and the variables are dropped.
 */
const REST_ROUTES = [
  '/user',
  '/personal_access_tokens/self',
  '/groups/:group',
  '/projects/:project',
  '/projects/:project/pipelines/:pipeline/jobs',
  '/projects/:project/issues/:issue/links',
  '/projects/:project/merge_requests/:mergeRequest/related_issues',
];

const segmentsOf = (path: string): string[] => path.split('/').filter((segment) => segment !== '');

// Matching a whole template rather than filtering segments is what makes this fail closed: a
// segment is printed only where the template that matched declares a literal, so a group named
// `self` cannot reach the log by resembling a route word.
const restRoute = (url: string): string => {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return 'REST';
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

/** What `Failed to fetch …` names, which is a route or an operation and never an identifier. */
export const requestLabel = (request: { gql: string } | { rest: string }): string =>
  'gql' in request ? gqlLabel(request.gql) : restRoute(request.rest);

/**
 * What the caller throws, given what it has: whatever the GraphQL client threw, or the response
 * the REST half was refused with. Anything the GraphQL half cannot read passes through, so a
 * transport failure keeps the reason undici put on it.
 */
export const requestFailure = async (failed: { gql: unknown } | { rest: Response }): Promise<unknown> =>
  'gql' in failed ? graphQLFailure(failed.gql) : restFailure(failed.rest);
