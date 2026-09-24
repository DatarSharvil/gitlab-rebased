import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HEALTH_PATH, LIVENESS_PATH, passageFor } from '~/service/gating/gate';
import { METRICS_PATH, metricsPort } from '~/service/metrics/exposing';
import { ROOT } from './tree';

const MANIFESTS = ['.runway/runway.yml', '.runway/runway-staging.yml'];

const PROBES = ['startup_probe', 'readiness_probe', 'liveness_probe'] as const;

const A_GATE = { REBASED_GATE_PASSWORD: 'a-password-long-enough-to-be-a-gate' };

/** Read by line: no YAML parser is a dependency. */
const blockOf = (manifest: string, key: string): string => {
  const lines = manifest.split('\n');
  const start = lines.indexOf(`  ${key}:`);
  if (start < 0) return '';
  const end = lines.findIndex((line, at) => at > start && !line.startsWith('   '));

  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
};

const fieldOf = (block: string, field: string): string | undefined =>
  new RegExp(`^\\s+${field}:\\s*['"]?([^'"\\n]+?)['"]?\\s*$`, 'm').exec(block)?.[1];

const itemsOf = (block: string): string[] =>
  [...block.matchAll(/^\s+-\s*['"]?([^'"\n]+?)['"]?\s*$/gm)].map(([, item]) => item);

describe.each(MANIFESTS)('the Runway manifest %s', (name) => {
  const manifest = readFileSync(join(ROOT, name), 'utf8');
  const observability = blockOf(manifest, 'observability');

  it('has the collector scrape the port and path the service exposes its counts on', () => {
    const told = `${name} must set spec.observability.scrape_targets to localhost:<the metrics port> and metrics_path to what src/service/metrics/exposing.ts serves`;

    expect(itemsOf(observability), told).toEqual([`localhost:${metricsPort({})}`]);
    expect(fieldOf(observability, 'metrics_path'), told).toBe(METRICS_PATH);
  });

  it('keeps the CPU between requests, so a batch of spans and a scrape run once the response is sent', () => {
    expect(
      fieldOf(manifest, 'request_based_billing'),
      `${name} must set spec.request_based_billing: false. Cloud Run throttles the CPU of a request-billed instance between requests, so the span exporter's batch timer and the collector's scrape stall until the next request arrives, and traces from a quiet period arrive late or not at all.`,
    ).toBe('false');
  });

  it('asks readiness whether the store answers, and liveness only whether the process does', () => {
    const told = `${name}: readiness_probe reads ${HEALTH_PATH}, liveness_probe reads ${LIVENESS_PATH}, so a store outage takes the instance out of rotation rather than restarting it`;

    expect(fieldOf(blockOf(manifest, 'readiness_probe'), 'path'), told).toBe(HEALTH_PATH);
    expect(fieldOf(blockOf(manifest, 'liveness_probe'), 'path'), told).toBe(LIVENESS_PATH);
  });

  it.each(PROBES)('probes with %s a path the gate lets through, a probe having no password', async (probe) => {
    const path = fieldOf(blockOf(manifest, probe), 'path') ?? '';
    const url = new URL(path, 'https://rebased.example.com');

    expect(await passageFor(new Request(url), url, A_GATE), `${name}: ${probe} reads ${path || 'nothing'}`).toBe(
      'through',
    );
  });
});
