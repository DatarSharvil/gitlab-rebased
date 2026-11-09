export interface StorybookIndex {
  readonly entries: Readonly<
    Record<
      string,
      { readonly type: string; readonly id: string; readonly title: string; readonly tags?: readonly string[] }
    >
  >;
}

const SHOT = ['Frames/', 'Levels/', 'Service/surface/StorySurface'];

export const LIVE = 'live';

export const visualShots = (...indices: readonly StorybookIndex[]): string[] =>
  [
    ...new Set(
      indices.flatMap((index) =>
        Object.values(index.entries)
          .filter(
            ({ type, title, tags = [] }) =>
              type === 'story' && SHOT.some((prefix) => title.startsWith(prefix)) && !tags.includes(LIVE),
          )
          .map(({ id }) => id),
      ),
    ),
  ].sort();
