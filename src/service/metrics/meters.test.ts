import { describe, expect, it } from 'vitest';
import { asyncLocalScope } from '~/cli/async_scope';
import { gather } from '~/cli/gather';
import { toMemory } from '~/cli/run/sink';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { silentLogger } from '~/cli/testing/silent_logger';
import { WORLD } from '~/cli/testing/world';
import { FAILURE_REASONS, STOP_REASONS } from '~/shared/gatherEndings';
import { meters } from './meters';

const PER_PROCESSOR = ['rebased_gather_requests_total', 'rebased_gather_retries_total', 'rebased_gather_paced_seconds_total', 'rebased_gather_processor_failures_total', 'rebased_gather_processor_seconds_total']; // biome-ignore format: one list a line

describe('what the service counts, as a scrape reads it', () => {
  it('puts a method no route answers under one label, a client choosing it and the series budget being shared', async () => {
    const counted = meters();

    counted.answered('/404', 'PROPFIND', 404, 0.001);
    counted.answered('/404', 'BREW', 404, 0.001);

    expect(await counted.exposition()).toContain(
      'rebased_http_requests_total{route="/404",method="other",page="",status="4xx"} 2',
    );
  });

  it('names every gather outcome and every run state at 0 before any happened, increase() counting a series from its first scrape', async () => {
    const scraped = await meters().exposition();

    for (const [where, reasons] of [
      ['server', STOP_REASONS],
      ['browser', FAILURE_REASONS],
    ] as const) {
      expect(scraped).toContain(`rebased_gathers_started_total{where="${where}"} 0`);
      expect(scraped).toContain(`rebased_gather_duration_seconds_count{where="${where}"} 0`);
      for (const reason of reasons) {
        expect(scraped).toContain(`rebased_gathers_total{where="${where}",outcome="stopped",reason="${reason}"} 0`);
      }
    }
    expect(scraped).not.toContain('rebased_gathers_total{where="browser",outcome="stopped",reason="shut down"}');
    for (const outcome of ['stored', 'dropped']) expect(scraped).toContain(`rebased_gathers_total{where="server",outcome="${outcome}"} 0`); // biome-ignore format: one check a line
    expect(scraped).toContain('rebased_gathers_total{where="browser",outcome="gathered"} 0');
    for (const state of ['queued', 'running']) {
      expect(scraped).toContain(`rebased_server_runs{state="${state}"} 0`);
    }
  });

  it('names at 0, before any gather, every processor a gather charges', async () => {
    const scraped = await meters().exposition();
    const { requests } = await gather({
      transport: gitlabDouble(NOTHING_FOREIGN_IS_READABLE),
      config: { instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year, publicOnly: true },
      sink: toMemory(),
      logger: silentLogger(),
      scope: asyncLocalScope(),
    });

    expect(requests.length).toBeGreaterThan(0);
    for (const { processor } of requests) {
      for (const name of PER_PROCESSOR) expect(scraped).toContain(`${name}{processor="${processor}"} 0`);
    }
  });
});
