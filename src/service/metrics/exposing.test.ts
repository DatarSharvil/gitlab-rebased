import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writtenLines } from '../testing/stdout';
import { exposing, METRICS_PATH, metricsPort } from './exposing';
import { meters } from './meters';

let written: Record<string, unknown>[] = [];
const opened: Server[] = [];

beforeEach(() => {
  written = writtenLines();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(opened.splice(0).map((server) => new Promise((done) => server.close(done))));
});

const listening = async (server: Server): Promise<string> => {
  opened.push(server);
  await once(server, 'listening');

  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

describe('the port a scrape reads the counts on', () => {
  it('answers the metrics path with every count, in the format it says it is in', async () => {
    const counted = meters();
    counted.sent('accepted');

    const answer = await fetch(`${await listening(exposing(counted, 0, '127.0.0.1'))}${METRICS_PATH}`);

    expect(answer.status).toBe(200);
    expect(answer.headers.get('content-type')).toBe(counted.contentType);
    expect(await answer.text()).toContain('rebased_reports_sent_total{outcome="accepted"} 1');
  });

  it.each([
    ['another path', 'GET', '/up'],
    ['another method', 'POST', METRICS_PATH],
  ])('answers %s with 404, being there for a scrape alone', async (_case, method, path) => {
    const at = await listening(exposing(meters(), 0, '127.0.0.1'));

    expect((await fetch(`${at}${path}`, { method })).status).toBe(404);
  });

  it('says it could not listen, and why, rather than taking the service down with it', async () => {
    const taken = await listening(exposing(meters(), 0, '127.0.0.1'));
    const port = Number(new URL(taken).port);
    const second = exposing(meters(), port, '127.0.0.1');

    await once(second, 'error');

    expect(written).toEqual([
      expect.objectContaining({ severity: 'ERROR', message: 'Metrics not exposed', port, error_type: 'Error' }),
    ]);
  });

  it('says it could not listen where the port it was given is no port', () => {
    exposing(meters(), Number.NaN, '127.0.0.1');

    expect(written).toEqual([expect.objectContaining({ message: 'Metrics not exposed', error_type: 'RangeError' })]);
  });

  it('answers a scrape it could not count with 500, and says why', async () => {
    const failing = { ...meters(), exposition: () => Promise.reject(new Error('A collector threw')) };

    const answer = await fetch(`${await listening(exposing(failing, 0, '127.0.0.1'))}${METRICS_PATH}`);

    expect(answer.status).toBe(500);
    expect(written).toEqual([
      expect.objectContaining({ message: 'Metrics not exposed', error_message: 'A collector threw' }),
    ]);
  });
});

describe('the metrics port', () => {
  it('is 9090 unless the deployment names another', () => {
    expect(metricsPort({})).toBe(9090);
    expect(metricsPort({ REBASED_METRICS_PORT: '' })).toBe(9090);
    expect(metricsPort({ REBASED_METRICS_PORT: '9464' })).toBe(9464);
  });
});
