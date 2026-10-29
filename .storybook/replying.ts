import type { StoryContext } from '@storybook/vue3-vite';

export type Reply = { readonly status?: number; readonly json?: unknown } | 'pending';

/** Keyed by path, or by `METHOD path`, which wins: Storybook merges a story's reply into its meta's field by field. */
export type Replies = Readonly<Record<string, Reply | readonly Reply[] | (() => Reply)>>;

const keyOf = (replies: Replies, input: RequestInfo | URL, init?: RequestInit): string | undefined => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();

  return [`${method} ${url.pathname}`, url.pathname].find((key) => key in replies);
};

const inTurns = (replied: Replies[string]): replied is readonly Reply[] => Array.isArray(replied);

export const replying = ({ parameters }: StoryContext): (() => void) => {
  const replies: Replies = parameters.replies ?? {};
  const theNetwork = window.fetch;
  const asked = new Map<string, number>();

  window.fetch = async (input, init) => {
    const key = keyOf(replies, input, init);
    const replied = key === undefined ? undefined : replies[key];

    if (key === undefined || replied === undefined) return theNetwork.call(window, input, init);
    const times = asked.get(key) ?? 0;
    const reply =
      typeof replied === 'function'
        ? replied()
        : inTurns(replied)
          ? replied[Math.min(times, replied.length - 1)]
          : replied;

    asked.set(key, times + 1);
    if (reply === undefined) return theNetwork.call(window, input, init);
    if (reply === 'pending') return new Promise<Response>(() => {});
    const { status = 200, json } = reply;

    return json === undefined ? new Response(null, { status }) : Response.json(json, { status });
  };
  return () => {
    window.fetch = theNetwork;
  };
};
