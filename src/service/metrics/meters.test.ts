import { describe, expect, it } from 'vitest';
import { meters } from './meters';

describe('what the service counts, as a scrape reads it', () => {
  it('puts a method no route answers under one label, a client choosing it and the series budget being shared', async () => {
    const counted = meters();

    counted.answered('/404', 'PROPFIND', 404, 0.001);
    counted.answered('/404', 'BREW', 404, 0.001);

    expect(await counted.exposition()).toContain(
      'rebased_http_requests_total{route="/404",method="other",status="4xx"} 2',
    );
  });
});
