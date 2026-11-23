export const MEASURED = 'rebased:measure';

export const MOMENTS = {
  sign_in_start: { method: ['gitlab'] },
  share: { method: ['linkedin', 'x', 'native', 'link', 'copy', 'download'], content_type: ['card'] },
  story_start: { from: ['play', 'card', 'level'] },
  story_complete: { content_type: ['story'] },
  dashboard_open: { content_type: ['dashboard'] },
  page_takedown: {},
  create_own: { placement: ['start', 'level', 'end'] },
  contribute_open: { placement: ['home'], content_type: ['join', 'level_up'] },
} as const;

type Moments = typeof MOMENTS;

type Params<M extends keyof Moments> = {
  [K in keyof Moments[M]]: Moments[M][K] extends readonly (infer V)[] ? V : never;
};

export interface Measured {
  readonly name: string;
  readonly params: Readonly<Record<string, unknown>>;
}

export const measure = <M extends keyof Moments>(name: M, params: Params<M>): void => {
  document.dispatchEvent(new CustomEvent<Measured>(MEASURED, { detail: { name, params } }));
};
