import { describe, expect, it } from 'vitest';
import { asyncLocalScope } from './async_scope';
import { RequestCensus, UNATTRIBUTED, UNSCOPED } from './census';
import { GitLabApiClient, type GitLabTransport } from './client';
import { ApiRequestError } from './request_failure';
import { withoutRetryBackoff } from './testing/etl_harness';
import { silentLogger } from './testing/silent_logger';

const answering = (answer: unknown): GitLabTransport => ({
  gql: <T>(): Promise<T> => Promise.resolve(answer as T),
  rest: <T>(): Promise<T> => Promise.resolve(answer as T),
});

const rejecting = (error: unknown): GitLabTransport => ({
  gql: () => Promise.reject(error),
  rest: () => Promise.reject(error),
});

/** The client makes one of these per attempt; nothing here reads it. */
const SIGNAL = new AbortController().signal;

const tick = () => new Promise((done) => setImmediate(done));

describe('the request census', () => {
  // The scope the command line runs under, so these read the attribution the CLI really gets.
  const scope = asyncLocalScope();

  it('charges a request to the processor that was in flight when it went out', async () => {
    const census = new RequestCensus(scope);
    const transport = census.counting(answering({}));

    await scope.run('epics', () => transport.gql('query {}', {}, SIGNAL));

    expect(census.byProcessor()).toEqual([{ processor: 'epics', requests: 1 }]);
  });

  // Both halves, or a processor that reaches GitLab over REST reads as one that asks for nothing.
  it('counts a REST request the same as a GraphQL one', async () => {
    const census = new RequestCensus(scope);
    const transport = census.counting(answering({}));

    await scope.run('issues', async () => {
      await transport.gql('query {}', {}, SIGNAL);
      await transport.rest('https://gitlab.example.com/api/v4/user', SIGNAL, 'private-token');
    });

    expect(census.byProcessor()).toEqual([{ processor: 'issues', requests: 2 }]);
    expect(census.total).toBe(2);
  });

  // A variable set on the way in would charge whichever processor started last for everything in the air.
  it('holds the charge across the awaits inside a processor, and across another running beside it', async () => {
    const census = new RequestCensus(scope);
    const transport = census.counting(answering({}));

    await Promise.all([
      scope.run('epics', async () => {
        await tick();
        await transport.gql('query {}', {}, SIGNAL);
        await tick();
        await transport.gql('query {}', {}, SIGNAL);
      }),
      scope.run('issues', () => transport.gql('query {}', {}, SIGNAL)),
    ]);

    expect(census.byProcessor()).toEqual([
      { processor: 'epics', requests: 2 },
      { processor: 'issues', requests: 1 },
    ]);
  });

  // Named rather than dropped: a hole reported as a row is one somebody can go and close.
  it('charges a request issued outside every processor to nobody in particular', async () => {
    const census = new RequestCensus(scope);

    await census.counting(answering({})).gql('query {}', {}, SIGNAL);

    expect(census.byProcessor()).toEqual([{ processor: UNATTRIBUTED, requests: 1 }]);
  });

  // What a runtime with no async context costs, said once here rather than found out from a report.
  // The total still stands: it is the per-processor breakdown that a browser run has to do without.
  it('charges every request to nobody in particular when the run is handed no scope to read', async () => {
    const census = new RequestCensus(UNSCOPED);
    const transport = census.counting(answering({}));

    await UNSCOPED.run('epics', () => transport.gql('query {}', {}, SIGNAL));

    expect(census.byProcessor()).toEqual([{ processor: UNATTRIBUTED, requests: 1 }]);
    expect(census.total).toBe(1);
  });

  it('reports the processor that asked for most first, and settles a tie by name', async () => {
    const census = new RequestCensus(scope);
    const transport = census.counting(answering({}));
    const ask = (processor: string, times: number) =>
      scope.run(processor, async () => {
        for (let request = 0; request < times; request++) {
          await transport.gql('query {}', {}, SIGNAL);
        }
      });

    await ask('user_info', 1);
    await ask('issues', 3);
    await ask('epics', 1);

    expect(census.byProcessor()).toEqual([
      { processor: 'issues', requests: 3 },
      { processor: 'epics', requests: 1 },
      { processor: 'user_info', requests: 1 },
    ]);
  });

  it('hands back what the transport answered, and the failure it did not', async () => {
    const refused = new ApiRequestError('403 Forbidden', { status: 403 });

    await expect(new RequestCensus(scope).counting(answering('an answer')).gql('query {}', {}, SIGNAL)).resolves.toBe(
      'an answer',
    );
    await expect(
      new RequestCensus(scope).counting(rejecting(refused)).rest('url', SIGNAL, 'private-token'),
    ).rejects.toBe(refused);
  });

  // Under the retry loop rather than over it: five attempts on one query is five requests, not one.
  it('counts every attempt the client spends, because every attempt is a request', async () => {
    const census = new RequestCensus(scope);
    const timedOut = new ApiRequestError('Request timed out.', { status: 503 });
    const client = new GitLabApiClient(
      'test-token',
      'https://gitlab.example.com',
      silentLogger(),
      census.counting(rejecting(timedOut)),
    );

    await withoutRetryBackoff(() => scope.run('epics', () => client.fetchGql('query {}', {})).catch(() => undefined));

    expect(census.byProcessor()).toEqual([{ processor: 'epics', requests: GitLabApiClient.MAX_ATTEMPTS }]);
  });
});
