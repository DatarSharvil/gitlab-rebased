import { describe, expect, it } from 'vitest';
import { clockAt, takeDownYourYear, waitingOnGitLab, yearsToGather, yourYears } from './yourYears';

const answering = (answer: { status?: number; body?: unknown } | Error) => {
  const asked: { url: string; init?: RequestInit }[] = [];
  const send: typeof fetch = async (input, init) => {
    asked.push({ url: String(input), init });
    if (answer instanceof Error) throw answer;

    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
      status: answer.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  return { asked, send };
};

const HELD = { years: [{ year: '2026', at: '/dmeister93/2026', gatheredAt: '2026-09-01T14:00:00.000Z' }] };

describe('the years a signed-in viewer holds', () => {
  it('are those the service answers for their account', async () => {
    const service = answering({ body: HELD });

    expect(await yourYears(service.send)).toEqual(HELD.years);
    expect(service.asked.map(({ url }) => url)).toEqual(['/years']);
  });

  it.each([
    ['it refuses to say', { status: 401, body: { refused: 'Sign in' } }],
    ['it answers with something no reader can make sense of', { body: { years: 'lots' } }],
    [
      'it names an address elsewhere',
      { body: { years: [{ ...HELD.years[0], at: 'https://elsewhere.example.com/' }] } },
    ],
    ['it names no gather time', { body: { years: [{ year: '2026', at: '/dmeister93/2026' }] } }],
    ['it cannot be reached', new Error('offline')],
  ])('are none where %s, rather than a failure', async (_case, answer) => {
    expect(await yourYears(answering(answer).send)).toEqual([]);
  });
});

describe('the years a viewer may ask to gather', () => {
  const NOW = Date.parse('2026-10-07T12:00:00Z');

  it('are every year from their account’s creation up to this one, newest first', () => {
    expect(yearsToGather('2026-06-01T08:00:00Z', Date.parse('2028-03-01T12:00:00Z'))).toEqual([2028, 2027, 2026]);
  });

  it('begin at 2025 for an account created before it', () => {
    expect(yearsToGather('2023-06-01T08:00:00Z', NOW)).toEqual([2026, 2025]);
  });

  it.each([
    ['the instance gave no readable date for its creation', 'a while back'],
    ['it was created after this one, by the instance’s clock', '2027-01-01T00:00:00Z'],
  ])('are this one alone where %s', (_case, joinedAt) => {
    expect(yearsToGather(joinedAt, NOW)).toEqual([2026]);
  });
});

describe('a year a viewer takes down', () => {
  it('is asked for by its year alone', async () => {
    const service = answering({ status: 204 });

    await takeDownYourYear('2026', service.send);

    expect(service.asked).toEqual([
      {
        url: '/years',
        init: { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: '{"year":2026}' },
      },
    ]);
  });

  it('fails with what the service said where it refused', async () => {
    const service = answering({ status: 401, body: { refused: 'Sign in to see and take down your own years.' } });

    await expect(takeDownYourYear('2026', service.send)).rejects.toThrow(
      'Sign in to see and take down your own years.',
    );
  });

  it('fails naming the status where the refusal is unreadable', async () => {
    await expect(takeDownYourYear('2026', answering({ status: 502 }).send)).rejects.toThrow('502');
  });
});

describe('a run waiting on GitLab', () => {
  it('says until when, as hours and minutes on the reader’s clock', () => {
    expect(waitingOnGitLab('2027-01-02T16:04:05.000Z', 'UTC')).toBe("Waiting for GitLab's rate limit until 16:04");
    expect(waitingOnGitLab('2027-01-02T16:04:05.000Z', 'Asia/Kolkata')).toBe("Waiting for GitLab's rate limit until 21:34"); // biome-ignore format: one case a line
  });

  it('reads the clock it waits until on its own, for the loader to set beside the sets', () => {
    expect(clockAt('2027-01-02T16:04:05.000Z', 'Asia/Kolkata')).toBe('21:34');
  });
});
