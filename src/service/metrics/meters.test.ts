import { describe, expect, it } from 'vitest';
import type { SitePath } from '~/web/components/sitePages';
import { meters } from './meters';

const SUBJECT_YEAR = '/[subject]/[...year]';

describe('what the service counts, as a scrape reads it', () => {
  it('is Prometheus text format', () => {
    expect(meters().contentType).toMatch(/^text\/plain; version=0\.0\.4/);
  });

  it('counts a request under its route template, method and status class', async () => {
    const counted = meters();

    counted.answered(SUBJECT_YEAR, 'GET', 200, 0.05);
    counted.answered(SUBJECT_YEAR, 'GET', 204, 0.05);
    counted.answered(SUBJECT_YEAR, 'GET', 404, 0.05);

    const read = await counted.exposition();

    expect(read).toContain(
      'rebased_http_requests_total{route="/[subject]/[...year]",method="GET",status="2xx",page=""} 2',
    );
    expect(read).toContain(
      'rebased_http_requests_total{route="/[subject]/[...year]",method="GET",status="4xx",page=""} 1',
    );
  });

  it('holds how long a request took by route template and method, for a latency quantile', async () => {
    const counted = meters();

    counted.answered('/publish', 'POST', 200, 0.2);
    counted.answered('/publish', 'POST', 500, 3);

    const read = await counted.exposition();

    expect(read).toContain('rebased_http_request_duration_seconds_count{route="/publish",method="POST",page=""} 2');
    expect(read).toContain('rebased_http_request_duration_seconds_sum{route="/publish",method="POST",page=""} 3.2');
    expect(read).toContain(
      'rebased_http_request_duration_seconds_bucket{le="0.25",route="/publish",method="POST",page=""} 1',
    );
  });

  it.each<[string, SitePath]>([
    ['story', ''],
    ['stats', 'stats'],
    ['impact', 'impact'],
  ])('counts and times a report page rendered under page="%s"', async (label, page) => {
    const counted = meters();

    counted.answered(SUBJECT_YEAR, 'GET', 200, 0.05, page);

    const read = await counted.exposition();

    expect(read).toContain(
      `rebased_http_requests_total{route="/[subject]/[...year]",method="GET",status="2xx",page="${label}"} 1`,
    );
    expect(read).toContain(
      `rebased_http_request_duration_seconds_count{route="/[subject]/[...year]",method="GET",page="${label}"} 1`,
    );
  });

  it('counts a page the site has not got under none, however it arrived', async () => {
    const counted = meters();

    // @ts-expect-error: a page is one of the site's, never a subject or a path.
    counted.answered(SUBJECT_YEAR, 'GET', 404, 0.05, 'dmeister93');

    const read = await counted.exposition();

    expect(read).not.toContain('dmeister93');
    expect(read).toContain(
      'rebased_http_requests_total{route="/[subject]/[...year]",method="GET",status="4xx",page=""} 1',
    );
    expect(read).toContain(
      'rebased_http_request_duration_seconds_count{route="/[subject]/[...year]",method="GET",page=""} 1',
    );
  });

  it('puts a method no route answers under one label, a client choosing it and the series budget being shared', async () => {
    const counted = meters();

    counted.answered('/404', 'PROPFIND', 404, 0.001);
    counted.answered('/404', 'BREW', 404, 0.001);

    expect(await counted.exposition()).toContain(
      'rebased_http_requests_total{route="/404",method="other",status="4xx",page=""} 2',
    );
  });

  it('counts a sent report by how it ended, accepted or the reason it was refused', async () => {
    const counted = meters();

    counted.sent('accepted');
    counted.sent('failed checks');
    counted.sent('failed checks');

    const read = await counted.exposition();

    expect(read).toContain('rebased_reports_sent_total{outcome="accepted"} 1');
    expect(read).toContain('rebased_reports_sent_total{outcome="failed checks"} 2');
  });

  it('counts a server gather by how it ended, and what each processor spent, re-sent and failed', async () => {
    const counted = meters();

    counted.gathered('stopped');
    counted.requested('network_graph', 12);
    counted.resent('network_graph');
    counted.failedIn('run_capabilities');

    const read = await counted.exposition();

    expect(read).toContain('rebased_gathers_total{outcome="stopped"} 1');
    expect(read).toContain('rebased_gather_requests_total{processor="network_graph"} 12');
    expect(read).toContain('rebased_gather_retries_total{processor="network_graph"} 1');
    expect(read).toContain('rebased_gather_processor_failures_total{processor="run_capabilities"} 1');
  });

  it('keeps one set of counts per registry, so two never share a series', async () => {
    const one = meters();

    one.sent('accepted');

    expect(await meters().exposition()).not.toContain('rebased_reports_sent_total{outcome="accepted"} 1');
  });
});
