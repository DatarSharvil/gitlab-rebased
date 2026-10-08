import { once } from 'node:events';
import { createServer, type IncomingHttpHeaders, type RequestListener, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { compressing } from './compressing';

const A_PAGE = `<!doctype html><title>a page</title>${'<p>the same paragraph again</p>'.repeat(2_000)}`;

let serving: Server | undefined;

afterEach(() => {
  serving?.closeAllConnections();
  serving?.close();
  serving = undefined;
});

interface Answered {
  readonly status: number;
  readonly headers: IncomingHttpHeaders;
  readonly body: Buffer;
}

/** `fetch` asks for and undoes the encoding itself, so it could not tell an encoded answer from a plain one. */
const askedOf = async (listener: RequestListener, headers: Record<string, string> = {}, method = 'GET') => {
  serving = compressing(createServer(listener));
  serving.listen(0, '127.0.0.1');
  await once(serving, 'listening');
  const { port } = serving.address() as AddressInfo;

  return new Promise<Answered>((resolve, reject) => {
    const asking = request({ host: '127.0.0.1', port, path: '/', method, headers }, (answer) => {
      const chunks: Buffer[] = [];

      answer.on('data', (chunk: Buffer) => chunks.push(chunk));
      answer.on('end', () => resolve({ status: answer.statusCode ?? 0, headers: answer.headers, body: Buffer.concat(chunks) })); // biome-ignore format: one line
      answer.on('error', reject);
    });

    asking.on('error', reject);
    asking.end();
  });
};

const aPage: RequestListener = (_request, response) => {
  response.writeHead(200, { 'content-type': 'text/html', vary: 'cookie' });
  response.end(A_PAGE);
};

describe('what the server compresses', () => {
  it.each([
    ['br', brotliDecompressSync],
    ['gzip', gunzipSync],
  ])('answers a page asked for with %s in that encoding', async (encoding, decoded) => {
    const answer = await askedOf(aPage, { 'accept-encoding': encoding });

    expect(answer.headers['content-encoding']).toBe(encoding);
    expect(answer.body.length).toBeLessThan(A_PAGE.length / 10);
    expect(decoded(answer.body).toString()).toBe(A_PAGE);
  });

  it('answers one asked for with neither as it was written', async () => {
    const answer = await askedOf(aPage);

    expect(answer.headers['content-encoding']).toBeUndefined();
    expect(answer.body.toString()).toBe(A_PAGE);
  });

  it.each([
    ['one weighed above the other', 'br;q=0.5, gzip', 'gzip'],
    ['one refused', 'br;q=0, gzip', 'gzip'],
    ['any encoding', '*', 'br'],
    ['both, equally', 'gzip, deflate, br, zstd', 'br'],
  ])('picks between them given %s', async (_case, accepted, encoding) => {
    expect((await askedOf(aPage, { 'accept-encoding': accepted })).headers['content-encoding']).toBe(encoding);
  });

  it.each([
    ['asked for with an encoding', { 'accept-encoding': 'gzip' }],
    ['asked for without one', {}],
  ])('tells a cache the answer depends on the encoding, when %s', async (_case, headers) => {
    expect((await askedOf(aPage, headers)).headers.vary).toBe('cookie, accept-encoding');
  });

  it('compresses a file sent as it is on disk, dropping the length and ranges of the bytes on disk', async () => {
    const answer = await askedOf(
      (_request, response) => {
        response.setHeader('content-type', 'text/javascript; charset=utf-8');
        response.setHeader('content-length', Buffer.byteLength(A_PAGE));
        response.setHeader('accept-ranges', 'bytes');
        Readable.from([A_PAGE.slice(0, 100), A_PAGE.slice(100)]).pipe(response);
      },
      { 'accept-encoding': 'gzip' },
    );

    expect(answer.headers['content-length']).toBeUndefined();
    expect(answer.headers['accept-ranges']).toBeUndefined();
    expect(gunzipSync(answer.body).toString()).toBe(A_PAGE);
  });

  it('compresses an answer whose headers were handed over as one list of names and values', async () => {
    const answer = await askedOf(
      (_request, response) => {
        response.writeHead(200, ['content-type', 'text/html']);
        response.end(A_PAGE);
      },
      { 'accept-encoding': 'gzip' },
    );

    expect(gunzipSync(answer.body).toString()).toBe(A_PAGE);
  });

  it('ends an answer once, however often it is told to', async () => {
    const answer = await askedOf(
      (_request, response) => {
        response.setHeader('content-type', 'text/html');
        response.end(A_PAGE);
        response.end('and more');
      },
      { 'accept-encoding': 'gzip' },
    );

    expect(gunzipSync(answer.body).toString()).toBe(A_PAGE);
  });

  it('keeps up with a body of megabytes streamed faster than it is sent', async () => {
    const large = A_PAGE.repeat(100);
    const answer = await askedOf(
      (_request, response) => {
        response.setHeader('content-type', 'text/html');
        Readable.from(large.match(/[\s\S]{1,65536}/g) ?? []).pipe(response);
      },
      { 'accept-encoding': 'br' },
    );

    expect(brotliDecompressSync(answer.body).toString()).toBe(large);
  });

  it('answers what was written without headers of its own, Node writing them on the first write', async () => {
    const answer = await askedOf(
      (_request, response) => {
        response.setHeader('content-type', 'application/json');
        response.write(A_PAGE.slice(0, 10));
        response.end(A_PAGE.slice(10));
      },
      { 'accept-encoding': 'gzip' },
    );

    expect(gunzipSync(answer.body).toString()).toBe(A_PAGE);
  });
});

describe('what it leaves as it was written', () => {
  const answering =
    (status: number, headers: Record<string, string>, body = A_PAGE): RequestListener =>
    (_request, response) => {
      response.writeHead(status, headers);
      response.end(body);
    };

  it.each([
    ['an image', answering(200, { 'content-type': 'image/png' })],
    ['an answer already encoded', answering(200, { 'content-type': 'text/html', 'content-encoding': 'zstd' })],
    ['an answer a cache may not transform', answering(200, { 'content-type': 'text/html', 'cache-control': 'no-transform' })], // biome-ignore format: one case a line
    [
      'an answer of a few bytes',
      answering(200, { 'content-type': 'text/html', 'content-length': '11' }, 'a few bytes'),
    ],
    ['part of a file', answering(206, { 'content-type': 'text/html', 'content-range': 'bytes 0-9/100' })],
  ])('leaves %s', async (_case, listener) => {
    const answer = await askedOf(listener, { 'accept-encoding': 'gzip' });

    expect(answer.headers['content-encoding']).not.toBe('gzip');
    expect(answer.body.length).toBeGreaterThan(0);
  });

  it('answers a page unchanged since the reader held it with no body, varying as the page did', async () => {
    const answer = await askedOf(answering(304, { etag: 'W/"held"', vary: 'cookie' }, ''), {
      'accept-encoding': 'gzip',
    });

    expect(answer.status).toBe(304);
    expect(answer.headers['content-encoding']).toBeUndefined();
    expect(answer.headers.vary).toBe('cookie, accept-encoding');
    expect(answer.body.length).toBe(0);
  });

  it('answers a HEAD with nothing encoded, there being no body to encode', async () => {
    const answer = await askedOf(aPage, { 'accept-encoding': 'gzip' }, 'HEAD');

    expect(answer.headers['content-encoding']).toBeUndefined();
    expect(answer.headers.vary).toBe('cookie, accept-encoding');
  });
});
