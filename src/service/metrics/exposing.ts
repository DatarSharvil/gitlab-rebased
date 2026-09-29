import { createServer, type Server } from 'node:http';
import { failureOf, log } from '../logging/serviceLog';
import { type Meters, theMeters } from './meters';

export const METRICS_PATH = '/metrics';

const METRICS_PORT = 9090;

export const metricsPort = (env: Record<string, string | undefined> = process.env): number =>
  env.REBASED_METRICS_PORT ? Number(env.REBASED_METRICS_PORT) : METRICS_PORT;

export const exposing = (meters: Meters, port: number, host: string): Server => {
  const server = createServer(async (request, response) => {
    if (request.method !== 'GET' || request.url !== METRICS_PATH) {
      response.writeHead(404).end();
      return;
    }
    try {
      const body = await meters.exposition();

      response.writeHead(200, { 'content-type': meters.contentType }).end(body);
    } catch (cause) {
      log.write('Metrics not exposed', { port, ...failureOf(cause) });
      response.writeHead(500).end();
    }
  });

  server.on('error', (cause) => log.write('Metrics not exposed', { port, ...failureOf(cause) }));
  try {
    // Node keeps a process alive while a server listens, and the adapter's is the one that should.
    server.listen(port, host).unref();
  } catch (cause) {
    log.write('Metrics not exposed', { port, ...failureOf(cause) });
  }
  return server;
};

let exposed = false;

export const exposeMetrics = (env: Record<string, string | undefined> = process.env): void => {
  if (exposed) return;
  exposed = true;
  exposing(theMeters, metricsPort(env), env.HOST ?? 'localhost');
};
