const A_READ = new Set(['GET', 'HEAD']);

const KB = 1024;

const MB = 1024 * KB;

/** Cloud Run refuses an HTTP/1 request over 32 MiB before it reaches the service. */
export const PUBLISH_LIMIT_BYTES = 32 * MB;

interface AdmittedBody {
  readonly type: string;
  readonly limit: number;
}

export const A_REPORT: AdmittedBody = { type: 'application/json', limit: PUBLISH_LIMIT_BYTES };

export const A_YEAR: AdmittedBody = { type: 'application/json', limit: KB };

export const AN_ENDING: AdmittedBody = { type: 'application/json', limit: KB };

export const A_ROUND: AdmittedBody = { type: 'application/json', limit: 16 * KB };

export const A_ROSTER: AdmittedBody = { type: 'application/json', limit: MB };

export const A_PASSWORD: AdmittedBody = { type: 'application/x-www-form-urlencoded', limit: 16 * KB };

export const A_BATCH: AdmittedBody = { type: 'application/x-www-form-urlencoded', limit: 64 * KB };

const A_LENGTH = /^\d+$/;

const NOT_KEPT = { 'cache-control': 'no-store' };

/** Behind the proxy that terminates TLS, a browser's https arrives as http. */
export const fromThisOrigin = ({ method, headers }: Request): boolean => {
  if (A_READ.has(method) || !headers.has('cookie')) return true;

  const origin = headers.get('origin');
  const host = headers.get('host');

  return origin !== null && host !== null && URL.parse(origin)?.host === host.toLowerCase();
};

export const refused = (status: number, refusal: string): Response =>
  Response.json({ refused: refusal }, { status, headers: NOT_KEPT });

export const refusedUnread = ({ headers }: Request, { type, limit }: AdmittedBody): Response | undefined => {
  const sent = headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const declared = headers.get('content-length');

  if (sent !== type) return refused(415, `Send the body as ${type}.`);
  if (declared === null || !A_LENGTH.test(declared)) return refused(411, 'Declare the length of the body.');
  if (Number(declared) > limit) return refused(413, `A body sent here is at most ${limit} bytes.`);
  return undefined;
};
