import { describe, expect, it } from 'vitest';
import { asyncLocalScope } from './async_scope';
import { RequestCensus, UNATTRIBUTED, UNSCOPED } from './census';
import { GitLabApiClient, type GitLabTransport } from './client';
import { ApiRequestError } from './run/request_failure';
import { withoutRetryBackoff } from './testing/etl_harness';
import { everyRequest } from './testing/failing';
import { silentLogger } from './testing/silent_logger';

const answering = (answer: unknown): GitLabTransport => ({
  gql: <T>(): Promise<T> => Promise.resolve(answer as T),
  envelope: () => Promise.resolve([]),
  rest: <T>(): Promise<T> => Promise.resolve(answer as T),
});

const rejecting = (error: unknown): GitLabTransport => everyRequest(() => Promise.reject(error));

const SIGNAL = new AbortController().signal;

const tick = () => new Promise((done) => setImmediate(done));

const asked = (requests: number) => ({ requests, operations: { GQL: requests } });

describe('the request census', () => {
  const scope = asyncLocalScope();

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
      { processor: 'epics', ...asked(2) },
      { processor: 'issues', ...asked(1) },
    ]);
  });

  it('charges a request issued outside every processor to nobody in particular', async () => {
    const census = new RequestCensus(scope);

    await census.counting(answering({})).gql('query {}', {}, SIGNAL);

    expect(census.byProcessor()).toEqual([{ processor: UNATTRIBUTED, ...asked(1) }]);
  });

  it('charges every request to nobody in particular when the run is handed no scope to read', async () => {
    const census = new RequestCensus(UNSCOPED);
    const transport = census.counting(answering({}));

    await UNSCOPED.run('epics', () => transport.gql('query {}', {}, SIGNAL));

    expect(census.byProcessor()).toEqual([{ processor: UNATTRIBUTED, ...asked(1) }]);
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

    expect(census.byProcessor().map(({ processor }) => processor)).toEqual(['issues', 'epics', 'user_info']);
  });

  it('counts every attempt the client spends, because every attempt is a request', async () => {
    const census = new RequestCensus(scope);
    const unavailable = new ApiRequestError('503 Service Unavailable', { status: 503 });
    const client = new GitLabApiClient(silentLogger(), census.counting(rejecting(unavailable)));

    await withoutRetryBackoff(() => scope.run('epics', () => client.fetchGql('query {}', {})).catch(() => undefined));

    expect(census.byProcessor()).toEqual([{ processor: 'epics', ...asked(GitLabApiClient.MAX_ATTEMPTS) }]);
  });
});
