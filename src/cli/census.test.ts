import { describe, expect, it } from 'vitest';
import { processing, RequestCensus, UNATTRIBUTED } from './census';
import { GitLabApiClient, type GitLabTransport } from './client';
import { Logger } from './logger';
import { ApiRequestError } from './request_failure';
import { withoutRetryBackoff } from './testing/etl_harness';

class SilentLogger extends Logger {
  override info(): void {}
  override success(): void {}
  override warning(): void {}
  override error(): void {}
  override debug(): void {}
  override safe(): void {}
  override pastel(): void {}
}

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
  it('charges a request to the processor that was in flight when it went out', async () => {
    const census = new RequestCensus();
    const transport = census.counting(answering({}));

    await processing('epics', () => transport.gql('query {}', {}, SIGNAL));

    expect(census.byProcessor()).toEqual([{ processor: 'epics', requests: 1 }]);
  });

  // Both halves of the transport, or a processor that reaches GitLab over REST reads as one that
  // asks for nothing.
  it('counts a REST request the same as a GraphQL one', async () => {
    const census = new RequestCensus();
    const transport = census.counting(answering({}));

    await processing('issues', async () => {
      await transport.gql('query {}', {}, SIGNAL);
      await transport.rest('https://gitlab.example.com/api/v4/user', SIGNAL);
    });

    expect(census.byProcessor()).toEqual([{ processor: 'issues', requests: 2 }]);
    expect(census.total).toBe(2);
  });

  /**
   * A processor is a long chain of awaits and its requests overlap each other, so the charge has to
   * survive both. A variable set on the way in and read on the way out would charge whichever
   * processor started last for everything still in the air.
   */
  it('holds the charge across the awaits inside a processor, and across another running beside it', async () => {
    const census = new RequestCensus();
    const transport = census.counting(answering({}));

    await Promise.all([
      processing('epics', async () => {
        await tick();
        await transport.gql('query {}', {}, SIGNAL);
        await tick();
        await transport.gql('query {}', {}, SIGNAL);
      }),
      processing('issues', () => transport.gql('query {}', {}, SIGNAL)),
    ]);

    expect(census.byProcessor()).toEqual([
      { processor: 'epics', requests: 2 },
      { processor: 'issues', requests: 1 },
    ]);
  });

  // Named rather than dropped: a request no processor answers for is a hole in the census, and a
  // hole reported as a row is one somebody can go and close.
  it('charges a request issued outside every processor to nobody in particular', async () => {
    const census = new RequestCensus();

    await census.counting(answering({})).gql('query {}', {}, SIGNAL);

    expect(census.byProcessor()).toEqual([{ processor: UNATTRIBUTED, requests: 1 }]);
  });

  it('reports the processor that asked for most first, and settles a tie by name', async () => {
    const census = new RequestCensus();
    const transport = census.counting(answering({}));
    const ask = (processor: string, times: number) =>
      processing(processor, async () => {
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

    await expect(new RequestCensus().counting(answering('an answer')).gql('query {}', {}, SIGNAL)).resolves.toBe(
      'an answer',
    );
    await expect(new RequestCensus().counting(rejecting(refused)).rest('url', SIGNAL)).rejects.toBe(refused);
  });

  /**
   * Under the retry loop rather than over it. A run that spends five attempts on one query has made
   * five requests, and a count that said one would report the run as cheaper the worse the instance
   * answering it behaved.
   */
  it('counts every attempt the client spends, because every attempt is a request', async () => {
    const census = new RequestCensus();
    const timedOut = new ApiRequestError('Request timed out.', { status: 503 });
    const client = new GitLabApiClient(
      'test-token',
      'https://gitlab.example.com',
      new SilentLogger(),
      census.counting(rejecting(timedOut)),
    );

    await withoutRetryBackoff(() => processing('epics', () => client.fetchGql('query {}', {})).catch(() => undefined));

    expect(census.byProcessor()).toEqual([{ processor: 'epics', requests: GitLabApiClient.MAX_ATTEMPTS }]);
  });
});
