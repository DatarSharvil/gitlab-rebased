import { describe, expect, it } from 'vitest';
import { correlationIdFrom } from './correlation';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const asking = (requestId?: string): Headers =>
  new Headers(requestId === undefined ? {} : { 'x-request-id': requestId });

describe('the correlation id a request is logged under', () => {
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
});
