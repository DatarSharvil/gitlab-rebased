// PROTOTYPE, throwaway: replies that change as a story plays, so a flow can run on its own.
import type { RunState } from '../running/queue';
import type { YearHeld } from '../serving/yourYears';
import { A_VIEWER, IN_AN_HOUR, YEARS } from '../testing/stories';

/** Every state a server run reports, one per poll, as the service would send them. */
export const A_WHOLE_RUN: readonly RunState[] = [
  ...[3, 3, 2, 2, 1, 1].map((position) => ({ state: 'queued' as const, position })),
  ...[0, 1, 1, 2, 3, 3, 4].map((sets) => ({ state: 'running' as const, sets, of: 9 })),
  ...Array.from({ length: 5 }, () => ({ state: 'waiting' as const, until: IN_AN_HOUR, sets: 4, of: 9 })),
  ...[5, 6, 6, 7, 8, 8, 9].map((sets) => ({ state: 'running' as const, sets, of: 9 })),
  { state: 'stored', at: `/${A_VIEWER.username}/2026` },
];

export interface Script {
  signedIn: boolean;
  poll: number;
}

const HELD_AFTER: readonly YearHeld[] = [{ year: '2026', at: `/${A_VIEWER.username}/2026` }, ...YEARS];

/** Wraps whatever fetch the story's replies installed; answers `/session`, `/years` and `/runs` from `script`. */
export const scripted = (script: Script) => () => {
  const replying = window.fetch;

  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    const method = (init?.method ?? 'GET').toUpperCase();
    const stored = script.poll >= A_WHOLE_RUN.length;
    if (url.pathname === '/session' && method === 'GET')
      return script.signedIn
        ? Response.json({ viewer: A_VIEWER, expiresIn: 3600 })
        : new Response(null, { status: 204 });
    if (url.pathname === '/session') return new Response(null, { status: 204 });
    if (url.pathname === '/years') return Response.json({ years: stored ? HELD_AFTER : [] });
    if (url.pathname === '/runs') {
      const state = A_WHOLE_RUN[Math.min(script.poll, A_WHOLE_RUN.length - 1)];
      script.poll += 1;
      return Response.json(state);
    }
    return replying.call(window, input, init);
  };
  return () => {
    window.fetch = replying;
  };
};

export const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
