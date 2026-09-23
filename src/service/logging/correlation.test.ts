import { describe, expect, it } from 'vitest';
import { correlationId, correlationIdFrom, inCorrelation } from './correlation';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const waiting = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const asking = (requestId?: string): Headers =>
  new Headers(requestId === undefined ? {} : { 'x-request-id': requestId });

describe('the correlation id a request is logged under', () => {
  it('is the one the request arrived with, which is what joins a line here to one in the monolith', () => {
    expect(correlationIdFrom(asking('01JAZ7Q2X9KX3N8M4V5T6R7S8P'))).toBe('01JAZ7Q2X9KX3N8M4V5T6R7S8P');
  });

  it('is made up where none arrived', () => {
    expect(correlationIdFrom(asking())).toMatch(UUID);
    expect(correlationIdFrom(asking())).not.toBe(correlationIdFrom(asking()));
  });

  it.each([
    ['is empty', ''],
    ['carries markup', '<script>'],
    ['carries spaces', 'a request id'],
    ['is longer than any id a proxy mints', 'x'.repeat(129)],
  ])('is made up where the one that arrived %s', (_case, requestId) => {
    expect(correlationIdFrom(asking(requestId))).toMatch(UUID);
  });

  it('is what a line inside the request is written under, awaited or not, and not outside it', async () => {
    const outside = correlationId();

    const inside = await inCorrelation('a-request', async () => {
      await waiting(1);
      return correlationId();
    });

    expect(inside).toBe('a-request');
    expect(correlationId()).toBe(outside);
    expect(outside).toMatch(UUID);
  });

  it('keeps two requests in flight at once apart', async () => {
    const [first, second] = await Promise.all([
      inCorrelation('first', async () => {
        await waiting(5);
        return correlationId();
      }),
      inCorrelation('second', async () => {
        await waiting(1);
        return correlationId();
      }),
    ]);

    expect([first, second]).toEqual(['first', 'second']);
  });
});
