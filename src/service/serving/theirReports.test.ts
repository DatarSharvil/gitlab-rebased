import { describe, expect, it } from 'vitest';
import { theirLatestReport, theirReports } from './theirReports';

const answering = (answer: { status?: number; body?: unknown } | Error) => {
  const asked: string[] = [];
  const send: typeof fetch = async (input) => {
    asked.push(String(input));
    if (answer instanceof Error) throw answer;

    return new Response(JSON.stringify(answer.body ?? {}), {
      status: answer.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  return { asked, send };
};

describe('the reports a service holds of somebody’s', () => {
  it('are the years it answered with, asked for by the name they signed in under', async () => {
    const instance = answering({ body: { subject: 'dmeister93', years: ['2026', '2025'] } });

    expect(await theirReports('dmeister93', instance.send)).toEqual(['2026', '2025']);
    expect(instance.asked).toEqual(['/reports/dmeister93']);
  });

  // A username is a path segment here, and GitLab allows characters a path would otherwise read.
  it('are asked for under a name escaped into the path, not spliced into it', async () => {
    const instance = answering({ body: { years: [] } });
    await theirReports('a/../b', instance.send);

    expect(instance.asked).toEqual(['/reports/a%2F..%2Fb']);
  });

  // A page offering somebody their own report is a courtesy. None of these is worth a failure on
  // it: the address they can always type is the one the card falls back to saying.
  it.each([
    ['it holds none of theirs', { body: { years: [] } }],
    ['it refuses to say', { status: 500 }],
    ['it answers with something no reader can make sense of', { body: { years: 'lots' } }],
    ['it answers with nothing at all', { body: null }],
    ['it cannot be reached', new Error('offline')],
  ])('are none where %s, rather than a failure', async (_case, answer) => {
    expect(await theirReports('dmeister93', answering(answer).send)).toEqual([]);
  });
});

describe('the report a viewer is sent to on signing in', () => {
  it('is the newest of their own, which is the year they most likely came for', async () => {
    const instance = answering({ body: { years: ['2026', '2025'] } });

    expect(await theirLatestReport('dmeister93', instance.send)).toBe('/dmeister93/2026');
  });

  it('is nowhere where the service holds none of theirs, so nothing sends them to a miss', async () => {
    expect(await theirLatestReport('dmeister93', answering({ body: { years: [] } }).send)).toBeUndefined();
  });
});
