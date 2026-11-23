import { describe, expect, it } from 'vitest';
import { BUILD_TAG } from '~/web/sideQuest/bugRun/world';
import { boardFor } from './bugRunBoard';

const A_ROUND = { seed: 7, build: BUILD_TAG, log: '0C' };

const sending = () => {
  const sent: { url: string; init?: RequestInit }[] = [];
  const send: typeof fetch = async (input, init) => {
    sent.push({ url: String(input), init });
    return new Response(null, { status: 204 });
  };

  return { sent, send };
};

describe('the board a service page connects', () => {
  it('sends a signed-in viewer’s round to the score route as JSON, outliving the page', () => {
    const { sent, send } = sending();

    boardFor(true, send).send?.(A_ROUND);

    expect(sent).toEqual([
      {
        url: '/bug-run/scores',
        init: {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(A_ROUND),
          keepalive: true,
        },
      },
    ]);
  });

  it('sends nothing for a reader not signed in', () => {
    expect(boardFor(false).send).toBeUndefined();
  });

  it('names the leaderboard for anybody', () => {
    expect(boardFor(false).leaderboard).toBe('/bug-run/leaderboard');
  });

  it('shrugs off a service that does not answer, the round being lost to the board alone', async () => {
    const send: typeof fetch = () => Promise.reject(new TypeError('Failed to fetch'));

    expect(() => boardFor(true, send).send?.(A_ROUND)).not.toThrow();
  });
});
