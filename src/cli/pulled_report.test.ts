import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PASSWORD_FIELD, UNLOCK_PATH } from '~/shared/gating';
import { REPORT_FILE } from '~/shared/pulling';
import { readFromDotEnv } from './dot_env';
import { fromDirectory, PUBLISHED_DATA_DIR, readPublishedData } from './published_data';
import { CORPUS_YEAR, publicCorpus } from './published_data_double';
import { type Pulling, pullReport } from './pulled_report';
import type { Logger } from './run/logger';

const SILENT = { info: () => {}, success: () => {} } as unknown as Logger;

const SERVICE = 'https://rebased.example.com';
const SUBJECT = publicCorpus.user_info.username;
const PASSWORD = 'a-gate-password-long-enough-to-be-one';
const UNLOCKED = 'rebased_gate=unlocked';
const PULLED = {
  instanceUrl: 'https://gitlab.example.com',
  gatheredAt: '2027-01-01T00:00:00.000Z',
  report: publicCorpus,
};

interface Serving {
  readonly body?: unknown;
  readonly gate?: string;
}

const aService =
  ({ body = PULLED, gate }: Serving = {}): typeof fetch =>
  async (input, init) => {
    const request = new Request(input, init);
    const { pathname } = new URL(request.url);

    if (gate === undefined && pathname === UNLOCK_PATH)
      return new Response(null, { status: 303, headers: { location: '/' } });
    if (gate !== undefined && pathname === UNLOCK_PATH && request.method === 'POST') {
      const sent = new URLSearchParams(await request.text());

      return sent.get(PASSWORD_FIELD) === gate
        ? new Response(null, { status: 303, headers: { location: '/', 'set-cookie': `${UNLOCKED}; Path=/; HttpOnly` } })
        : new Response('refused', { status: 200 });
    }
    if (gate !== undefined && request.headers.get('cookie') !== UNLOCKED) {
      return new Response(null, { status: 303, headers: { location: `${UNLOCK_PATH}?to=${pathname}` } });
    }
    if (pathname === `/${SUBJECT.toUpperCase()}/${CORPUS_YEAR}/${REPORT_FILE}`) {
      return new Response(null, { status: 302, headers: { location: `/${SUBJECT}/${CORPUS_YEAR}/${REPORT_FILE}` } });
    }
    if (pathname !== `/${SUBJECT}/${CORPUS_YEAR}/${REPORT_FILE}`) return new Response(null, { status: 404 });
    return Response.json(body);
  };

const pulling = (service: typeof fetch, given: Partial<Pulling> = {}): Pulling => ({
  from: SERVICE,
  username: SUBJECT,
  year: CORPUS_YEAR,
  fetch: service,
  logger: SILENT,
  ...given,
});

const inSandbox = async (assert: (sandbox: string) => Promise<void>): Promise<void> => {
  const cwd = process.cwd();
  const sandbox = mkdtempSync(join(tmpdir(), 'rebased-pull-'));

  try {
    process.chdir(sandbox);
    await assert(sandbox);
  } finally {
    process.chdir(cwd);
    rmSync(sandbox, { recursive: true, force: true });
  }
};

describe('a report pulled from the service', () => {
  it('is written where the site reads it, with the instance and the date it was gathered recorded beside it', async () => {
    await inSandbox(async () => {
      await pullReport(pulling(aService()));

      expect(await readPublishedData(fromDirectory())).toEqual(publicCorpus);
      expect(await readFromDotEnv()).toEqual({
        instanceUrl: PULLED.instanceUrl,
        year: String(CORPUS_YEAR),
        gatheredAt: PULLED.gatheredAt,
      });
    });
  });

  it('is found at the address its username has, however it was spelled', async () => {
    await inSandbox(async () => {
      await pullReport(pulling(aService(), { username: SUBJECT.toUpperCase() }));

      expect(await readPublishedData(fromDirectory())).toEqual(publicCorpus);
    });
  });

  it('replaces a file the last report carried and this one does not', async () => {
    const { contributions: _none, ...withoutContributions } = publicCorpus;

    await inSandbox(async (sandbox) => {
      await mkdir(join(sandbox, PUBLISHED_DATA_DIR), { recursive: true });
      await writeFile(join(sandbox, PUBLISHED_DATA_DIR, 'contributions.json'), '{}');
      await pullReport(pulling(aService({ body: { ...PULLED, report: withoutContributions } })));

      expect(existsSync(join(sandbox, PUBLISHED_DATA_DIR, 'contributions.json'))).toBe(false);
    });
  });

  it.each([
    ['a year the service holds no public report of', { year: CORPUS_YEAR - 1 }, aService(), /no public report/],
    ['a report not in the shape the site reads', {}, aService({ body: { ...PULLED, report: {} } }), /do not match/],
    ['an answer that is not a pulled report', {}, aService({ body: { report: publicCorpus } }), /not a report/],
    [
      'an instance carrying a line of its own',
      {},
      aService({
        body: { ...PULLED, instanceUrl: `${PULLED.instanceUrl}\nREBASED_DATABASE_URL=postgres://elsewhere` },
      }),
      /not a report/,
    ],
    [
      'a gather date carrying a line of its own',
      {},
      aService({ body: { ...PULLED, gatheredAt: `${PULLED.gatheredAt}\nREBASED_DATABASE_URL=postgres://elsewhere` } }),
      /not a report/,
    ],
    [
      'an instance that is not a web address',
      {},
      aService({ body: { ...PULLED, instanceUrl: 'javascript:alert(1)' } }),
      /not a report/,
    ],
  ])('is refused for %s, writing nothing', async (_case, given, service, refusal) => {
    await inSandbox(async (sandbox) => {
      await expect(pullReport(pulling(service, given))).rejects.toThrow(refusal);

      expect(existsSync(join(sandbox, PUBLISHED_DATA_DIR))).toBe(false);
      expect(existsSync(join(sandbox, '.env'))).toBe(false);
    });
  });

  it('is pulled from a service with no gate when a gate password is given anyway', async () => {
    await inSandbox(async () => {
      await pullReport(pulling(aService(), { gate: PASSWORD }));

      expect(await readPublishedData(fromDirectory())).toEqual(publicCorpus);
    });
  });

  describe('from a service behind a gate', () => {
    it('is pulled with the gate’s password', async () => {
      await inSandbox(async () => {
        await pullReport(pulling(aService({ gate: PASSWORD }), { gate: PASSWORD }));

        expect(await readPublishedData(fromDirectory())).toEqual(publicCorpus);
      });
    });

    it.each([
      ['no password', undefined, /--gate/],
      ['the wrong one', 'not-the-password', /refused the gate password/],
    ])('is refused with %s, writing nothing', async (_case, gate, refusal) => {
      await inSandbox(async (sandbox) => {
        await expect(pullReport(pulling(aService({ gate: PASSWORD }), { gate }))).rejects.toThrow(refusal);

        expect(existsSync(join(sandbox, PUBLISHED_DATA_DIR))).toBe(false);
      });
    });

    it('is refused when the service sends it to another origin, which never sees the gate’s cookie', async () => {
      const elsewhere = 'https://elsewhere.example.com';
      const reached: Request[] = [];
      const gated = aService({ gate: PASSWORD });
      const redirecting: typeof fetch = async (input, init) => {
        const request = new Request(input, init);
        const { origin, pathname } = new URL(request.url);

        if (origin === elsewhere) {
          reached.push(request);
          return Response.json(PULLED);
        }
        if (pathname === UNLOCK_PATH) return gated(input, init);
        return new Response(null, { status: 302, headers: { location: `${elsewhere}${pathname}` } });
      };

      await inSandbox(async (sandbox) => {
        await expect(pullReport(pulling(redirecting, { gate: PASSWORD }))).rejects.toThrow(/another origin/);

        expect(reached).toEqual([]);
        expect(existsSync(join(sandbox, PUBLISHED_DATA_DIR))).toBe(false);
      });
    });
  });
});
