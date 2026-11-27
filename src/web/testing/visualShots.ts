export interface StorybookIndex {
  readonly entries: Readonly<
    Record<
      string,
      { readonly type: string; readonly id: string; readonly title: string; readonly tags?: readonly string[] }
    >
  >;
}

const SHOT = ['Levels/', 'Service/surface/StorySurface', 'Dashboard'];

const SHOT_PAGES = [
  'service-index-signincard--signed-in-years-held',
  'service-authorised-authorisingviewer--default',
  'service-bugrun-playbugrun--signed-out',
  'service-bugrun-leaderboardpage--many-pages',
  'service-report-noreportmessage--default',
  'service-operator-operatorforms--default',
  'service-operator-unlockform--default',
];

export const LIVE = 'live';

export const KEPT_CLEAR = '__keptClear';

export const visualShots = (...indices: readonly StorybookIndex[]): string[] =>
  [
    ...new Set(
      indices.flatMap((index) =>
        Object.values(index.entries)
          .filter(
            ({ type, id, title, tags = [] }) =>
              type === 'story' &&
              (SHOT.some((prefix) => title.startsWith(prefix)) || SHOT_PAGES.includes(id)) &&
              !tags.includes(LIVE),
          )
          .map(({ id }) => id),
      ),
    ),
  ].sort();
