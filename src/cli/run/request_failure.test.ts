import { analyzeDocument, ClientError, type GraphQLResponse } from 'graphql-request';
import { describe, expect, it } from 'vitest';
import { sourcesOf } from '~/rules/tree';
import { EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { MERGE_REQUEST_VARIANTS, type MergeRequestVariant } from '../merge_request/merge_request_variants';
import { collectStrings } from '../testing/collect_strings';
import { NO_CAPABILITY } from '../testing/etl_harness';
import {
  ceValidationResponse,
  clientErrorFrom,
  partialResolutionResponse,
  proxyFailureResponse,
} from '../testing/graphql_responses';
import { errorChain } from './logger';
import { ApiRequestError, requestFailure, requestLabel } from './request_failure';

const asApiRequestError = (error: unknown): ApiRequestError => {
  expect(error).toBeInstanceOf(ApiRequestError);
  return error as ApiRequestError;
};

const queryModules = () => sourcesOf('cli').filter(({ name }) => /(_fetch|queries\/[a-z_]+)\.ts$/.test(name));

const EVERY_DOCUMENT_THE_CLI_CAN_SEND = 30;

describe('naming a GraphQL request', () => {
  it('names the operation that failed, which the query text supplies for free', () => {
    expect(
      requestLabel({ gql: 'query IssuesAsAuthor($username: String!) { issues(authorUsername: $username) { count } }' }),
    ).toBe('GQL (IssuesAsAuthor)');
  });

  it('falls back to the bare label when a document has no name to report', () => {
    expect(requestLabel({ gql: '{ __typename }' })).toBe('GQL');
  });

  it('has a name to report for every document the CLI can send, and sends no mutation', async () => {
    const anonymous: string[] = [];
    const mutations: string[] = [];
    let checked = 0;

    const isDocument = (value: unknown): value is string =>
      typeof value === 'string' && /\b(query|mutation)\s*[\w(]/.test(value);

    const editions = [EVERY_CAPABILITY, NO_CAPABILITY];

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

    for (const { path, name: file } of queryModules()) {
      const module: Record<string, unknown> = await import(path);
      for (const [name, value] of Object.entries(module)) {
        for (const document of documentsFrom(value)) {
          checked++;
          const { operationName, isMutation } = analyzeDocument(document);
          if (operationName === undefined) {
            anonymous.push(`${file} ${name}`);
          }
          if (isMutation) {
            mutations.push(`${file} ${name}`);
          }
        }
      }
    }

    expect(checked).toBeGreaterThanOrEqual(EVERY_DOCUMENT_THE_CLI_CAN_SEND);
    expect(anonymous).toEqual([]);
    expect(mutations).toEqual([]);
  });
});

describe('naming a REST request', () => {
  it.each([
    ['https://gitlab.com/api/v4/user', 'REST /user'],
    ['https://gitlab.com/api/v4/personal_access_tokens/self', 'REST /personal_access_tokens/self'],
    ['https://gitlab.com/oauth/token/info', 'REST /oauth/token/info'],
    ['https://gitlab.com/api/v4/groups/gitlab-org%2Fcharts', 'REST /groups/:group'],
    ['https://gitlab.com/api/v4/projects/gitlab-org%2Fgitlab', 'REST /projects/:project'],
    ['https://gitlab.com/api/v4/projects/7/issues/3/links', 'REST /projects/:project/issues/:issue/links'],
    [
      'https://gitlab.com/api/v4/projects/7/merge_requests/3/related_issues',
      'REST /projects/:project/merge_requests/:mergeRequest/related_issues',
    ],
  ])('names %s', (url, route) => {
    expect(requestLabel({ rest: url })).toBe(route);
  });

  it('finds the version prefix under an instance subpath', () => {
    expect(requestLabel({ rest: 'https://example.com/gitlab/api/v4/groups/eng' })).toBe('REST /groups/:group');
  });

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

  const REST_URL = /`([^`\n]*(?:\/api\/v4\/|\/oauth\/)[^`\n]*)`/g;

  const EVERY_URL_THE_CLI_CAN_BUILD = 7;

  it('has a template for every REST URL the CLI builds', () => {
    const unnamed: string[] = [];
    let checked = 0;

    for (const { name, source } of sourcesOf('cli')) {
      for (const [, literal] of source.matchAll(REST_URL)) {
        if (!literal.startsWith('${')) {
          continue;
        }

        const built = literal.replace(/\$\{[^}]*\}/g, '1');
        const url = `https://gitlab.example.com${built.slice(built.indexOf('/')).split('?')[0]}`;

        checked++;
        if (requestLabel({ rest: url }) === 'REST') {
          unnamed.push(`${name} ${literal}`);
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

  it('passes anything that is not a ClientError through untouched', async () => {
    const error = new Error('fetch failed');

    expect(await requestFailure({ gql: error })).toBe(error);
  });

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

    expect(error.graphQLErrors[0].extensions.code).toBe('undefined\u001b[31mField');
  });
});

describe('reading how long a 429 asks to wait', () => {
  const RESETS = 'Tue, 05 Jan 2027 03:05:00 GMT';

  const restLimit = async (headers: Record<string, string>): Promise<ApiRequestError> =>
    asApiRequestError(
      await requestFailure({ rest: new Response('Retry later\n', { status: 429, statusText: 'Too Many Requests', headers }) }), // biome-ignore format: one response a line
    );

  it('reads an hour of Retry-After as an hour, cutting nothing', async () => {
    expect((await restLimit({ 'retry-after': '3600' })).retryAfterMs).toBe(3_600_000);
  });

  it('reads when RateLimit-ResetTime says the limit resets', async () => {
    expect(await restLimit({ 'ratelimit-resettime': RESETS })).toMatchObject({
      retryAfterMs: undefined,
      resetsAt: Date.parse('2027-01-05T03:05:00.000Z'),
    });
  });

  it('reads neither from a 429 that carries no header, as the Projects, Groups and Users APIs send', async () => {
    expect(await restLimit({})).toMatchObject({ status: 429, retryAfterMs: undefined, resetsAt: undefined });
  });

  it('reads both off a GraphQL answer alike', async () => {
    const headers = new Headers({ 'retry-after': '120', 'ratelimit-resettime': RESETS });
    const limit = asApiRequestError(
      await requestFailure({ gql: new ClientError({ status: 429, headers, body: 'Retry later\n' } as unknown as GraphQLResponse, { query: '' }) }), // biome-ignore format: one response a line
    );

    expect(limit).toMatchObject({ retryAfterMs: 120_000, resetsAt: Date.parse('2027-01-05T03:05:00.000Z') });
  });
});

describe('describing a REST failure', () => {
  const json = (body: string): Record<string, string> => ({
    'content-type': 'application/json',
    'content-length': String(Buffer.byteLength(body)),
  });

  const lineFrom = async (body: string, headers: Record<string, string>, statusText = 'Forbidden'): Promise<string> =>
    asApiRequestError(await requestFailure({ rest: new Response(body, { status: 403, statusText, headers }) })).message;

  // HTTP/2 carries no reason phrase.
  it('says the status on its own when the server sends no reason phrase', async () => {
    const body = JSON.stringify({ message: '403 Forbidden' });

    expect(await lineFrom(body, json(body), '')).toBe('403 — 403 Forbidden');
  });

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

  it.each([
    ['one overlong value', { error_description: 'x'.repeat(2000) }],
    ['a short description beside an overlong code', { error_description: 'short', error: 'x'.repeat(2000) }],
  ])('caps the whole line, given %s', async (_case, payload) => {
    const body = JSON.stringify(payload);

    const line = await lineFrom(body, json(body));
    expect(line.replace('403 Forbidden — ', '')).toHaveLength(500);
  });

  // Cutting on UTF-16 units splits a surrogate pair, and half of one survives neither encode nor terminal.
  it('cuts the line between characters, not through one', async () => {
    const body = JSON.stringify({ error_description: `${'x'.repeat(499)}😀 and more` });

    const line = (await lineFrom(body, json(body))).replace('403 Forbidden — ', '');

    expect(line).toBe(`${'x'.repeat(499)}😀`);
    expect(line).toMatch(/😀$/u);
    expect(line).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u);
  });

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
