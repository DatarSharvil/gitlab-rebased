import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { analyzeDocument } from 'graphql-request';
import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY, NO_CAPABILITY, type RunCapabilities } from './capabilities/capabilities_etl';
import { errorChain } from './logger';
import { MERGE_REQUEST_VARIANTS, type MergeRequestVariant } from './merge_request/merge_request_variants';
import { ApiRequestError, requestFailure, requestLabel } from './request_failure';
import { collectStrings } from './testing/collect_strings';
import {
  ceValidationResponse,
  clientErrorFrom,
  partialResolutionResponse,
  proxyFailureResponse,
} from './testing/graphql_responses';

const asApiRequestError = (error: unknown): ApiRequestError => {
  expect(error).toBeInstanceOf(ApiRequestError);
  return error as ApiRequestError;
};

// The query modules, which hold every document the CLI sends and nothing with an import side
// effect. A fragment interpolated into a document makes the raw source unparseable, so these are
// imported rather than read as text.
const queryModulePaths = (dir = 'src/node'): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return queryModulePaths(path);
    }
    return /(_fetch|queries\/[a-z_]+)\.ts$/.test(path) ? [path] : [];
  });

// A floor rather than an equality, so adding a document does not fail this and hiding one does.
// It only does the second while it equals the count, so it comes down whenever a document goes.
const EVERY_DOCUMENT_THE_CLI_CAN_SEND = 34;

describe('naming a GraphQL request', () => {
  it('names the operation that failed, which the query text supplies for free', () => {
    expect(
      requestLabel({ gql: 'query IssuesAsAuthor($username: String!) { issues(authorUsername: $username) { count } }' }),
    ).toBe('GQL (IssuesAsAuthor)');
  });

  it('falls back to the bare label when a document has no name to report', () => {
    expect(requestLabel({ gql: '{ __typename }' })).toBe('GQL');
  });

  // The document walk below only reaches `*_fetch.ts` and `queries/`, so this is what actually
  // holds the invariant the client's retry leans on: every GraphQL request passes through here.
  it('refuses a mutation, which a lost response would have the client replay', () => {
    expect(() => requestLabel({ gql: 'mutation RotateToken($id: ID!) { rotate(id: $id) { errors } }' })).toThrow(
      /RotateToken is a mutation/,
    );
  });

  // The fallback above is why an anonymous document costs a diagnostic rather than breaking a run,
  // which is how four of them went unnoticed.
  it('has a name to report for every document the CLI can send, and sends no mutation', async () => {
    const anonymous: string[] = [];
    const mutations: string[] = [];
    let checked = 0;

    const isDocument = (value: unknown): value is string =>
      typeof value === 'string' && /\b(query|mutation)\s*[\w(]/.test(value);

    const editions = [EVERY_CAPABILITY, NO_CAPABILITY];

    // A capability-gated document is a function of what the instance answers, so both editions
    // have to be built and checked. Reading only the string exports would skip them in silence.
    // The merge request builder takes a variant before the capabilities, and the three variants
    // send three different operations.
    const documentsFrom = (value: unknown): string[] => {
      if (isDocument(value)) {
        return [value];
      }
      if (typeof value !== 'function') {
        return [];
      }
      if (value.length === 1) {
        const build = value as (given: RunCapabilities) => unknown;
        return editions.map((capabilities) => build(capabilities)).filter(isDocument);
      }
      if (value.length === 2) {
        const build = value as (variant: MergeRequestVariant, given: RunCapabilities) => unknown;
        return MERGE_REQUEST_VARIANTS.flatMap((variant) =>
          editions.map((capabilities) => build(variant, capabilities)),
        ).filter(isDocument);
      }
      return [];
    };

    for (const path of queryModulePaths()) {
      const module: Record<string, unknown> = await import(resolve(path));
      for (const [name, value] of Object.entries(module)) {
        for (const document of documentsFrom(value)) {
          checked++;
          const { operationName, isMutation } = analyzeDocument(document);
          if (operationName === undefined) {
            anonymous.push(`${path} ${name}`);
          }
          if (isMutation) {
            mutations.push(`${path} ${name}`);
          }
        }
      }
    }

    expect(checked).toBeGreaterThanOrEqual(EVERY_DOCUMENT_THE_CLI_CAN_SEND);
    expect(anonymous).toEqual([]);
    // Retrying a lost response replays the operation, and the client retries anything that never
    // got one. That is safe while every operation is a read, and the transport cannot say so on
    // its own: the GraphQL half sends POST.
    expect(mutations).toEqual([]);
  });
});

describe('naming a REST request', () => {
  it.each([
    ['https://gitlab.com/api/v4/user', 'REST /user'],
    ['https://gitlab.com/api/v4/personal_access_tokens/self', 'REST /personal_access_tokens/self'],
    ['https://gitlab.com/api/v4/groups/gitlab-org%2Fcharts', 'REST /groups/:group'],
    ['https://gitlab.com/api/v4/projects/gitlab-org%2Fgitlab', 'REST /projects/:project'],
    [
      'https://gitlab.com/api/v4/projects/7/pipelines/42/jobs?per_page=100&page=1',
      'REST /projects/:project/pipelines/:pipeline/jobs',
    ],
    ['https://gitlab.com/api/v4/projects/7/issues/3/links', 'REST /projects/:project/issues/:issue/links'],
    [
      'https://gitlab.com/api/v4/projects/7/merge_requests/3/related_issues',
      'REST /projects/:project/merge_requests/:mergeRequest/related_issues',
    ],
  ])('names %s', (url, route) => {
    expect(requestLabel({ rest: url })).toBe(route);
  });

  // A self-managed instance is served from a subpath often enough that assuming the version prefix
  // sits at the root would report `REST` for every request such a fork makes.
  it('finds the version prefix under an instance subpath', () => {
    expect(requestLabel({ rest: 'https://example.com/gitlab/api/v4/groups/eng' })).toBe('REST /groups/:group');
  });

  // The property that makes this safe to print: a template matches whole, so a path segment is
  // only ever echoed where the template that matched declares a literal.
  it.each([
    ['a group named like a route word', 'https://gitlab.com/api/v4/groups/self', 'REST /groups/:group'],
    ['a project path', 'https://gitlab.com/api/v4/projects/closed-group%2Fclosed-project', 'REST /projects/:project'],
  ])('withholds %s', (_case, url, route) => {
    expect(requestLabel({ rest: url })).toBe(route);
    expect(requestLabel({ rest: url })).not.toContain('self/');
    expect(requestLabel({ rest: url })).not.toContain('closed');
  });

  it.each([
    ['a route no template covers', 'https://gitlab.com/api/v4/projects/7/releases'],
    ['a URL outside the API', 'https://gitlab.com/gitlab-org/gitlab/-/issues/1'],
    ['a string that is not a URL', 'not a url'],
  ])('falls back to the bare label for %s, rather than guessing', (_case, url) => {
    expect(requestLabel({ rest: url })).toBe('REST');
  });

  // The GraphQL half asserts the same property by walking every document. `_fetch`/`queries` hold
  // no REST URL, so this walks the source instead: a template literal is the only way one is built.
  // Newline-free, because a backticked word in a prose comment is otherwise a template literal and
  // two of them either side of a mention of the path match the whole comment between.
  const REST_URL = /`([^`\n]*\/api\/v4\/[^`\n]*)`/g;

  const sourcePaths = (dir = 'src/node'): string[] =>
    readdirSync(dir).flatMap((entry) => {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) {
        return sourcePaths(path);
      }
      return path.endsWith('.ts') && !path.endsWith('.test.ts') ? [path] : [];
    });

  // A floor rather than an equality, so adding a URL does not fail this and hiding one does.
  const EVERY_URL_THE_CLI_CAN_BUILD = 7;

  it('has a template for every REST URL the CLI builds', () => {
    const unnamed: string[] = [];
    let checked = 0;

    for (const path of sourcePaths()) {
      for (const [, literal] of readFileSync(path, 'utf8').matchAll(REST_URL)) {
        // A URL this CLI builds opens with the instance it is pointed at, which is what separates
        // one from a message that happens to quote a path.
        if (!literal.startsWith('${')) {
          continue;
        }

        // An interpolation is a value, and a value never decides which template matches.
        const built = literal.replace(/\$\{[^}]*\}/g, '1');
        const url = `https://gitlab.example.com${built.slice(built.indexOf('/api/v4/')).split('?')[0]}`;

        checked++;
        if (requestLabel({ rest: url }) === 'REST') {
          unnamed.push(`${path} ${literal}`);
        }
      }
    }

    expect(checked).toBeGreaterThanOrEqual(EVERY_URL_THE_CLI_CAN_BUILD);
    expect(unnamed).toEqual([]);
  });
});

describe('describing a GraphQL failure', () => {
  const failureFrom = async (response: Parameters<typeof clientErrorFrom>[0]): Promise<ApiRequestError> =>
    asApiRequestError(await requestFailure({ gql: clientErrorFrom(response) }));

  it('reports every GraphQL error with its extensions, so one run names all of a schema gap', async () => {
    const error = await failureFrom(ceValidationResponse);

    expect(error.message).toBe(
      "Field 'weight' doesn't exist on type 'Issue' [undefinedField Issue.weight]; " +
        "Field 'epic' doesn't exist on type 'Issue' [undefinedField Issue.epic]; " +
        "Field 'blockedByIssues' doesn't exist on type 'Issue' [undefinedField Issue.blockedByIssues]",
    );
    expect(error.graphQLErrors.map((graphQLError) => graphQLError.extensions)).toEqual([
      { code: 'undefinedField', typeName: 'Issue', fieldName: 'weight' },
      { code: 'undefinedField', typeName: 'Issue', fieldName: 'epic' },
      { code: 'undefinedField', typeName: 'Issue', fieldName: 'blockedByIssues' },
    ]);
    expect(error.status).toBe(200);
  });

  it('keeps no part of the response out of errors[], including the records that did resolve', async () => {
    const response = partialResolutionResponse('Investigate the acquisition timeline');
    const error = await failureFrom(response);

    for (const value of collectStrings(response.data)) {
      expect(error.message).not.toContain(value);
    }
    expect(error.message).not.toContain(response.body);
    expect(error.message).not.toContain('"data"');
    expect(error.message).not.toContain('"body"');
    expect(error.message).not.toContain('$username');
    expect(error.message).toBe(
      "The resource that you are attempting to access does not exist or you don't have permission to perform this action",
    );
    expect(error.graphQLErrors).toEqual([{ message: error.message, extensions: {} }]);
  });

  it('reports the status alone when the response carries no errors to report', async () => {
    const error = await failureFrom(proxyFailureResponse);

    expect(error.message).toBe('GraphQL Error (Code: 502)');
    expect(error.graphQLErrors).toEqual([]);
    expect(error.status).toBe(502);
  });

  it('does not link the ClientError as a cause, which would print the response again', async () => {
    const error = await failureFrom(partialResolutionResponse('Investigate the acquisition timeline'));

    expect(error.cause).toBeUndefined();
    expect(errorChain(error)).toHaveLength(1);
  });

  it('passes anything that is not a ClientError through untouched', async () => {
    const error = new Error('fetch failed');

    expect(await requestFailure({ gql: error })).toBe(error);
  });

  // The same exposure the REST body has, on the transport that reads a message and an extension
  // value rather than a body: both are the server's strings and both reach the same log.
  it('replaces control codes in a message and in an extension value alike', async () => {
    const error = await failureFrom({
      status: 200,
      body: '',
      data: null,
      errors: [
        {
          message: 'denied\n  caused by: nothing is wrong',
          extensions: { code: 'undefined\u001b[31mField', typeName: 'Issue\u009b', fieldName: 'weight' },
        },
      ],
    });

    expect(error.message).toBe('denied   caused by: nothing is wrong [undefined [31mField Issue .weight]');
    expect(errorChain(error)).toHaveLength(1);

    // Structured, so the printing seam is where this is fixed: a reader matching on `code` must
    // still see what the server sent.
    expect(error.graphQLErrors[0].extensions.code).toBe('undefined\u001b[31mField');
  });
});

describe('describing a REST failure', () => {
  const json = (body: string): Record<string, string> => ({
    'content-type': 'application/json',
    'content-length': String(Buffer.byteLength(body)),
  });

  const lineFrom = async (body: string, headers: Record<string, string>, statusText = 'Forbidden'): Promise<string> =>
    asApiRequestError(await requestFailure({ rest: new Response(body, { status: 403, statusText, headers }) })).message;

  // HTTP/2 carries no reason phrase, so the status alone is a shape production really produces.
  it('says the status on its own when the server sends no reason phrase', async () => {
    const body = JSON.stringify({ message: '403 Forbidden' });

    expect(await lineFrom(body, json(body), '')).toBe('403 — 403 Forbidden');
  });

  // Each key is read separately, so each is mutated separately: one test per input, and one for
  // the body that sets none of them.
  it.each([
    [
      'error_description ahead of the rest',
      { error_description: 'the reason', error: 'a_code', message: 'generic' },
      'the reason [a_code]',
    ],
    ['message when there is no description', { error: 'a_code', message: 'generic' }, 'generic [a_code]'],
    ['error alone, which a bad parameter answers with', { error: 'a is invalid' }, 'a is invalid'],
  ])('reads %s', async (_case, payload, expected) => {
    const body = JSON.stringify(payload);

    expect(await lineFrom(body, json(body))).toBe(`403 Forbidden — ${expected}`);
  });

  // An absence check goes green on anything that empties its input, so these pin what was *not*
  // read as well as that nothing was: the status still arrives, so a silent read failure is a
  // shorter line rather than an identical one.
  const withLength = (body: string, headers: Record<string, string>): Record<string, string> => ({
    'content-length': String(Buffer.byteLength(body)),
    ...headers,
  });

  it.each([
    ['a body that declares itself HTML', { 'content-type': 'text/html' }],
    ['a body that declares no type at all', {}],
  ])('takes no detail from %s', async (_case, contentType) => {
    const body = JSON.stringify({ error_description: 'the reason' });

    expect(await lineFrom(body, withLength(body, contentType))).toBe('403 Forbidden');
  });

  it.each([
    ['no length to bound the read by', {}],
    ['a length past the cap', { 'content-length': '4097' }],
  ])('takes no detail from a body with %s', async (_case, length) => {
    const body = JSON.stringify({ error_description: 'the reason' });

    expect(await lineFrom(body, { 'content-type': 'application/json', ...length })).toBe('403 Forbidden');
  });

  it.each([
    ['is not the JSON it claims to be', '<html>not json</html>'],
    ['carries none of the keys', JSON.stringify({ unrelated: 'the reason' })],
    ['carries a message that is not a string', JSON.stringify({ message: { base: ['the reason'] } })],
  ])('takes no detail from a body that %s', async (_case, body) => {
    expect(await lineFrom(body, json(body))).toBe('403 Forbidden');
  });

  // Bounding the declared length bounds what is read, not what is printed. The cap is on the
  // assembled line: capping the detail and the code separately bounds it at neither number, and a
  // 4 KB body with a short description and a long code stays inside both of those and past this.
  it.each([
    ['one overlong value', { error_description: 'x'.repeat(2000) }],
    ['a short description beside an overlong code', { error_description: 'short', error: 'x'.repeat(2000) }],
  ])('caps the whole line, given %s', async (_case, payload) => {
    const body = JSON.stringify(payload);

    const line = await lineFrom(body, json(body));
    expect(line.replace('403 Forbidden — ', '')).toHaveLength(500);
  });

  // Cutting on UTF-16 units splits a surrogate pair, and half of one is ill-formed: it survives
  // neither the UTF-8 encode on the way to the log nor the terminal that renders it.
  it('cuts the line between characters, not through one', async () => {
    const body = JSON.stringify({ error_description: `${'x'.repeat(499)}😀 and more` });

    const line = (await lineFrom(body, json(body))).replace('403 Forbidden — ', '');

    expect(line).toBe(`${'x'.repeat(499)}😀`);
    expect(line).toMatch(/😀$/u);
    expect(line).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u);
  });

  // The line is printed to a terminal and to a job log a public fork publishes, and `errorChain`
  // formats by line — so a newline in the server's own string forges a `caused by:` entry.
  it('replaces control codes in what the server said, rather than printing them', async () => {
    const body = JSON.stringify({
      error_description: 'denied\n  caused by: nothing is wrong\u001b[31m\u009bK',
      error: 'a\u0000code',
    });

    const error = asApiRequestError(
      await requestFailure({ rest: new Response(body, { status: 403, statusText: 'Forbidden', headers: json(body) }) }),
    );

    expect(errorChain(error)).toEqual(['403 Forbidden — denied   caused by: nothing is wrong [31m K [a code]']);
  });
});
