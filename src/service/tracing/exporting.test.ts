import { once } from 'node:events';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writtenLines } from '../testing/stdout';
import { tracingFor } from './exporting';
import { spans } from './spans';

const TOKEN = 'glpat-an-ingest-token';

interface Received {
  readonly method?: string;
  readonly path?: string;
  readonly contentType?: string;
  readonly authorization?: string;
  readonly body: Buffer;
}

const opened: Server[] = [];

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(opened.splice(0).map((server) => new Promise((done) => server.close(done))));
});

const anEndpoint = async (answering = 200) => {
  const received: Received[] = [];
  let status = answering;
  const server = createServer(async (request: IncomingMessage, response) => {
    const chunks: Buffer[] = [];

    for await (const chunk of request) chunks.push(chunk as Buffer);
    received.push({
      method: request.method,
      path: request.url,
      contentType: request.headers['content-type'],
      authorization: request.headers.authorization,
      body: Buffer.concat(chunks),
    });
    response.writeHead(status, { 'content-type': 'application/x-protobuf' }).end();
  });

  opened.push(server.listen(0, '127.0.0.1'));
  await once(server, 'listening');

  return {
    at: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    received,
    answer: (next: number) => {
      status = next;
    },
  };
};

const answeredOnce = async (env: Record<string, string>) => {
  const tracing = tracingFor(env) ?? never();

  await spans(tracing.getTracer('a test')).answering('/[subject]/[...year]', 'GET', async () => new Response(null));
  await tracing.shutdown();
};

const never = (): never => {
  throw new Error('Nothing to trace with');
};

describe('where traces go', () => {
  it.each([
    ['unset', {}],
    ['empty', { REBASED_OBSERVABILITY_TOKEN: '' }],
  ])(
    'is nowhere while the ingest token is %s, so a checkout, a fork and the suite send nothing',
    async (_case, token) => {
      const { at, received } = await anEndpoint();

      expect(tracingFor({ OTEL_EXPORTER_OTLP_ENDPOINT: at, ...token })).toBeUndefined();
      expect(received).toEqual([]);
    },
  );

  it('is the endpoint named, over OTLP http/protobuf, with the ingest token as a bearer', async () => {
    const { at, received } = await anEndpoint();

    await answeredOnce({ OTEL_EXPORTER_OTLP_ENDPOINT: at, REBASED_OBSERVABILITY_TOKEN: TOKEN });

    expect(received.map(({ body, ...rest }) => rest)).toEqual([
      { method: 'POST', path: '/v1/traces', contentType: 'application/x-protobuf', authorization: `Bearer ${TOKEN}` },
    ]);
    expect(received[0].body.includes('/[subject]/[...year]')).toBe(true);
  });

  it('names the service, and nothing about the process that ran it, whose arguments name the subject of a gather', async () => {
    const { at, received } = await anEndpoint();

    await answeredOnce({ OTEL_EXPORTER_OTLP_ENDPOINT: at, REBASED_OBSERVABILITY_TOKEN: TOKEN });
    const [{ body }] = received;

    expect(body.includes('service.name')).toBe(true);
    expect(body.includes('rebased')).toBe(true);
    for (const withheld of ['process.', 'host.', ...process.argv.slice(1)]) expect(body.includes(withheld)).toBe(false);
  });

  it('says once that the endpoint refused them, and once that it took them again', async () => {
    const refusing = await anEndpoint(401);
    const env = { OTEL_EXPORTER_OTLP_ENDPOINT: refusing.at, REBASED_OBSERVABILITY_TOKEN: TOKEN };
    const tracing = tracingFor(env) ?? never();
    const traced = spans(tracing.getTracer('a test'));
    const answer = async () => new Response(null);

    for (const status of [401, 401, 200, 200]) {
      refusing.answer(status);
      await traced.answering('/', 'GET', answer);
      // An export the endpoint refused rejects the flush that asked for it.
      await tracing.forceFlush().catch(() => undefined);
    }

    expect(refusing.received).toHaveLength(4);
    expect(written).toEqual([
      expect.objectContaining({ severity: 'WARNING', message: 'Traces not exported', error_type: expect.any(String) }),
      expect.objectContaining({ severity: 'INFO', message: 'Traces exported again', seconds_out: expect.any(Number) }),
    ]);
    expect(JSON.stringify(written)).not.toContain(TOKEN);
  });
});
