const A_READ = new Set(['GET', 'HEAD']);

const MB = 1024 * 1024;

export const PUBLISH_LIMIT_BYTES = 8 * MB;

const A_LENGTH = /^\d+$/;

const NOT_KEPT = { 'cache-control': 'no-store' };

/** Behind the proxy that terminates TLS, a browser's https arrives as http. */
export const fromThisOrigin = ({ method, headers }: Request): boolean => {
  if (A_READ.has(method) || !headers.has('cookie')) return true;

  const origin = headers.get('origin');
  const host = headers.get('host');

  return origin !== null && host !== null && URL.parse(origin)?.host === host.toLowerCase();
};

const refused = (status: number, refusal: string): Response =>
  Response.json({ refused: refusal }, { status, headers: NOT_KEPT });

export const refusedUnread = ({ headers }: Request, limit: number): Response | undefined => {
  const type = headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const declared = headers.get('content-length');

  if (type !== 'application/json') return refused(415, 'Send the body as application/json.');
  if (declared === null || !A_LENGTH.test(declared)) return refused(411, 'Declare the length of the body.');
  if (Number(declared) > limit) return refused(413, `A body sent here is at most ${limit} bytes.`);
  return undefined;
};
