import type { IncomingMessage, OutgoingHttpHeaders, Server, ServerResponse } from 'node:http';
import type { Transform } from 'node:stream';
import { constants, createBrotliCompress, createGzip } from 'node:zlib';

type Encoding = 'br' | 'gzip';

const PREFERRED: readonly Encoding[] = ['br', 'gzip'];

const TEXT = /^(?:text\/|application\/(?:[\w.-]+\+)?(?:json|xml|javascript)\b|image\/svg\+xml\b)/i;

/** Below this, an encoding's own framing outweighs what it saves. */
const AT_LEAST_BYTES = 1_024;

const BODILESS = new Set([204, 304]);

const NOT_MODIFIED = 304;

const PARTIAL = 206;

/** Brotli's default quality, 11, takes seconds over a page of megabytes. */
const BROTLI_PARAMS = {
  [constants.BROTLI_PARAM_QUALITY]: 4,
  [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
};

const encodingFor = (accepted: string | undefined): Encoding | undefined => {
  const weights = new Map<string, number>();

  for (const offered of (accepted ?? '').toLowerCase().split(',')) {
    const [name = '', ...parameters] = offered.split(';').map((part) => part.trim());
    const weight = parameters.find((parameter) => parameter.startsWith('q='));

    weights.set(name, weight === undefined ? 1 : Number(weight.slice(2)) || 0);
  }
  const weightOf = (encoding: Encoding): number => weights.get(encoding) ?? weights.get('*') ?? 0;

  return PREFERRED.filter((encoding) => weightOf(encoding) > 0).sort(
    (one, other) => weightOf(other) - weightOf(one),
  )[0];
};

const varied = (response: ServerResponse): void => {
  const vary = String(response.getHeader('vary') ?? '');

  if (vary === '*' || /\baccept-encoding\b/i.test(vary)) return;
  response.setHeader('vary', vary === '' ? 'accept-encoding' : `${vary}, accept-encoding`);
};

const transformable = (response: ServerResponse): boolean =>
  !BODILESS.has(response.statusCode) &&
  response.statusCode !== PARTIAL &&
  TEXT.test(String(response.getHeader('content-type') ?? '')) &&
  !response.hasHeader('content-encoding') &&
  !/\bno-transform\b/i.test(String(response.getHeader('cache-control') ?? ''));

const worthIt = (request: IncomingMessage, response: ServerResponse): boolean =>
  request.method !== 'HEAD' &&
  Number(response.getHeader('content-length') ?? Number.POSITIVE_INFINITY) >= AT_LEAST_BYTES;

/** What Node's own `writeHead` does with headers handed to it once others were set. */
const applied = (response: ServerResponse, [status, ...rest]: unknown[]): unknown[] => {
  const [reason] = rest;
  const headers = (typeof reason === 'string' ? rest[1] : reason) as OutgoingHttpHeaders | string[] | undefined;

  response.statusCode = status as number;
  if (Array.isArray(headers)) {
    for (let at = 0; at < headers.length; at += 2) response.removeHeader(headers[at]);
    for (let at = 0; at < headers.length; at += 2) response.appendHeader(headers[at], headers[at + 1]);
  } else {
    for (const [name, value] of Object.entries(headers ?? {})) if (value !== undefined) response.setHeader(name, value);
  }
  return typeof reason === 'string' ? [status, reason] : [status];
};

type Writing = (chunk: unknown, ...rest: unknown[]) => boolean;

type Ending = (...args: unknown[]) => ServerResponse;

type Chunk = string | Uint8Array | null | undefined;

const encoderFor = (encoding: Encoding): Transform =>
  encoding === 'br' ? createBrotliCompress({ params: BROTLI_PARAMS }) : createGzip();

const compress = (request: IncomingMessage, response: ServerResponse): void => {
  const accepted = encodingFor(request.headers['accept-encoding']);
  const writeHead = response.writeHead.bind(response) as Ending;
  const write = response.write.bind(response) as Writing;
  const end = response.end.bind(response) as Ending;
  let encoder: Transform | undefined;

  const encoding = (chosen: Encoding): Transform => {
    const begun = encoderFor(chosen);

    response.setHeader('content-encoding', chosen);
    response.removeHeader('content-length');
    response.removeHeader('accept-ranges');
    begun.on('data', (chunk: Buffer) => write(chunk) || begun.pause());
    begun.on('drain', () => response.writableNeedDrain || response.emit('drain'));
    begun.on('error', (cause: Error) => response.destroy(cause));
    response.on('drain', () => begun.resume());
    response.on('close', () => begun.destroy());
    return begun;
  };

  response.writeHead = ((...args: unknown[]) => {
    const rest = applied(response, args);

    if (response.statusCode === NOT_MODIFIED) varied(response);
    if (transformable(response)) {
      varied(response);
      if (accepted !== undefined && worthIt(request, response)) encoder = encoding(accepted);
    }
    return writeHead(...rest);
  }) as ServerResponse['writeHead'];

  /** Node writes headers nobody wrote inside its own `write` and `end`, with the chunk already past this. */
  const headed = (chunk?: Chunk, chunkEncoding?: BufferEncoding): void => {
    if (response.headersSent) return;
    if (chunk != null && !BODILESS.has(response.statusCode) && !response.hasHeader('content-length')) {
      response.setHeader('content-length', Buffer.byteLength(chunk, chunkEncoding));
    }
    response.writeHead(response.statusCode);
  };

  response.write = ((chunk: Chunk, ...rest: unknown[]) => {
    headed();
    if (encoder === undefined) return write(chunk, ...rest);
    const [chunkEncoding, callback] = typeof rest[0] === 'function' ? [undefined, rest[0]] : rest;

    return (
      encoder.write(chunk, chunkEncoding as BufferEncoding, callback as (error?: Error | null) => void) &&
      !response.writableNeedDrain
    );
  }) as ServerResponse['write'];

  response.end = ((...args: unknown[]) => {
    const parts = typeof args.at(-1) === 'function' ? args.slice(0, -1) : args;
    const [chunk, chunkEncoding] = parts as [Chunk, BufferEncoding | undefined];

    headed(chunk, chunkEncoding);
    if (encoder === undefined) return end(...args);
    if (encoder.writableEnded) return response;
    encoder.on('end', () => end(...args.slice(parts.length)));
    if (chunk == null) encoder.end();
    else encoder.end(chunk, chunkEncoding ?? 'utf8');
    return response;
  }) as ServerResponse['end'];
};

export const compressing = (server: Server): Server => server.prependListener('request', compress);
