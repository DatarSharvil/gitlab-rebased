import type { Decorator } from '@storybook/vue3-vite';

export type Answer = { readonly status?: number; readonly json?: unknown } | 'pending';

/** Keyed by path, or by `METHOD path` where a story answers one method differently. */
export type Answers = Readonly<Record<string, Answer>>;

const theService = window.fetch.bind(window);

const answerTo = (answers: Answers, input: RequestInfo | URL, init?: RequestInit): Answer | undefined => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();

  return answers[`${method} ${url.pathname}`] ?? answers[url.pathname];
};

export const answering: Decorator = (story, { parameters }) => {
  const answers: Answers = parameters.answers ?? {};

  window.fetch = async (input, init) => {
    const answer = answerTo(answers, input, init);

    if (answer === undefined) return theService(input, init);
    if (answer === 'pending') return new Promise<Response>(() => {});
    const { status = 200, json } = answer;

    return json === undefined ? new Response(null, { status }) : Response.json(json, { status });
  };
  return story();
};
