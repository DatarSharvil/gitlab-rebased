import { describe, expect, it } from 'vitest';
import { BUILD_TAG } from '~/web/sideQuest/bugRun/world';
import { boardFor } from './bugRunBoard';

const A_ROUND = { seed: 7, build: BUILD_TAG, log: '0C' };

const sending = (answer: () => Response = () => Response.json({ kept: false })) => {
  const sent: { url: string; init?: RequestInit }[] = [];
  const send: typeof fetch = async (input, init) => {
    sent.push({ url: String(input), init });
    return answer();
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

  it('hears that the service kept the round', async () => {
    const { send } = sending(() => Response.json({ kept: true }));

    expect(await boardFor(true, send).send?.(A_ROUND)).toBe(true);
  });

  it.each([
    ['says it did not keep it', () => Response.json({ kept: false })],
    ['refuses it', () => Response.json({ refused: 'This round was not kept.' }, { status: 400 })],
    ['answers with no body', () => new Response(null, { status: 204 })],
    ['answers with something other than JSON', () => new Response('<html>', { status: 200 })],
    ['claims a kept round while failing', () => Response.json({ kept: true }, { status: 500 })],
  ])('hears no kept round when the service %s', async (_case, answer) => {
    const { send } = sending(answer);

    expect(await boardFor(true, send).send?.(A_ROUND)).toBe(false);
  });

  it('shrugs off a service that does not answer, the round being lost to the board alone', async () => {
    const send: typeof fetch = () => Promise.reject(new TypeError('Failed to fetch'));

    expect(await boardFor(true, send).send?.(A_ROUND)).toBe(false);
  });
});
