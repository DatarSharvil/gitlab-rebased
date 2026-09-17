import { describe, expect, it } from 'vitest';
import { publishedCorpus } from '~/cli/published_data_double';
import { PUBLISHED_FILES } from '~/cli/published_files';
import { PUBLISH_PATH } from '~/shared/publishing';
import { THE_INSTANCE } from '../testing/authorisationDouble';
import { reportIn, sendReport } from './sending';
import type { Run } from './shelf';

const HELD = { accessToken: 'an-access-token', expiresAt: Date.parse('2099-01-01T00:00:00.000Z') };

const arrived = PUBLISHED_FILES.map((file, at) => ({ name: file, records: publishedCorpus[file], afterMs: at }));

const aRun = (over: Partial<Run> = {}): Run => ({
  account: 42,
  username: publishedCorpus.user_info.username,
  year: 2026,
  instanceUrl: THE_INSTANCE.instanceUrl,
  startedAt: 0,
  arrivals: arrived,
  endedMs: 1000,
  ...over,
});

interface Asked {
  readonly url: string;
  readonly method?: string;
  readonly headers: Record<string, string>;
  readonly body: Record<string, unknown>;
}

const aService = (answer: unknown, status = 200): { asked: Asked[]; send: typeof fetch } => {
  const asked: Asked[] = [];
  const send: typeof fetch = (input, init) => {
    asked.push({
      url: String(input),
      method: init?.method,
      headers: { ...(init?.headers as Record<string, string> | undefined) },
      body: JSON.parse(String(init?.body ?? '{}')),
    });

    return Promise.resolve(new Response(JSON.stringify(answer), { status }));
  };

  return { asked, send };
};

describe('the report a browser gathered', () => {
  it('is the whole of one, out of the record sets the run put down', () => {
    expect(reportIn(aRun())).toEqual(publishedCorpus);
  });

  it('is nothing where the run is a record set short, a report being every file or none', () => {
    expect(reportIn(aRun({ arrivals: arrived.slice(1) }))).toBeUndefined();
  });

  // Assembled from the list the site reads rather than from what the shelf kept, so a set under a
  // name no schema covers cannot ride along into the store.
  it('is every file the site reads and nothing else the shelf happened to hold', () => {
    const run = aRun({ arrivals: [...arrived, { name: 'whatever_else', records: ['a-value'], afterMs: 9 }] });

    expect(Object.keys(reportIn(run) ?? {}).sort()).toEqual([...PUBLISHED_FILES].sort());
  });
});

describe('a report sent from the browser that gathered it', () => {
  it('is sent to the one route a report arrives at, as the run’s own year and instance', async () => {
    const service = aService({ url: '/rebased-demo/2026' });

    await sendReport(aRun(), HELD, service.send);

    expect(service.asked[0]?.url).toBe(PUBLISH_PATH);
    expect(service.asked[0]?.method).toBe('POST');
    // A string, the store keying a row by the spelling and every island filtering records by it.
    expect(service.asked[0]?.body.year).toBe('2026');
    expect(service.asked[0]?.body.instanceUrl).toBe(THE_INSTANCE.instanceUrl);
    expect(service.asked[0]?.body.report).toEqual(publishedCorpus);
  });

  // The cookie is what a browser sends whoever asked it to. A route that wrote to the store off one
  // is a route another site can have a reader's browser reach, so the credential is presented.
  it('presents the credential, rather than leaving the cookie to carry it', async () => {
    const service = aService({ url: '/rebased-demo/2026' });

    await sendReport(aRun(), HELD, service.send);

    expect(service.asked[0]?.headers.Authorization).toBe('Bearer an-access-token');
  });

  it('answers with the address the service says it is served at', async () => {
    const service = aService({ url: '/rebased-demo/2026' });

    expect(await sendReport(aRun(), HELD, service.send)).toBe('/rebased-demo/2026');
  });

  it('fails with the reason the service gave, which is a reason to show somebody', async () => {
    const service = aService({ refused: 'Only the subject of a report may send it' }, 403);

    await expect(sendReport(aRun(), HELD, service.send)).rejects.toThrow('Only the subject');
  });

  it.each([
    ['answers in a shape this page does not recognise', { stored: true }, 200],
    ['answers with nothing at all', undefined, 500],
  ])('fails where the service %s', async (_case, answer, status) => {
    const service = aService(answer, status);

    await expect(sendReport(aRun(), HELD, service.send)).rejects.toThrow(String(status));
  });

  it('is not sent at all where the run is a record set short', async () => {
    const service = aService({ url: '/rebased-demo/2026' });

    await expect(sendReport(aRun({ arrivals: arrived.slice(1) }), HELD, service.send)).rejects.toThrow('short');
    expect(service.asked).toEqual([]);
  });
});
