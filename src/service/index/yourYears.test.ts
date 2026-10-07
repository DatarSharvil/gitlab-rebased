import { describe, expect, it } from 'vitest';
import { takeDownYourYear, yourYears } from './yourYears';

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

const HELD = { years: [{ year: '2026', at: '/dmeister93/2026' }] };

describe('the years a signed-in viewer holds', () => {
  it('are those the service answers for their account', async () => {
    const service = answering({ body: HELD });

    expect(await yourYears(service.send)).toEqual(HELD.years);
    expect(service.asked.map(({ url }) => url)).toEqual(['/years']);
  });

  it.each([
    ['it refuses to say', { status: 401, body: { refused: 'Sign in' } }],
    ['it answers with something no reader can make sense of', { body: { years: 'lots' } }],
    ['it names an address elsewhere', { body: { years: [{ year: '2026', at: 'https://elsewhere.example.com/' }] } }],
    ['it cannot be reached', new Error('offline')],
  ])('are none where %s, rather than a failure', async (_case, answer) => {
    expect(await yourYears(answering(answer).send)).toEqual([]);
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
