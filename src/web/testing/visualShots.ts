export interface StorybookIndex {
  readonly entries: Readonly<Record<string, { readonly type: string; readonly id: string; readonly title: string }>>;
}

const FRAMES = 'Frames/';

export const visualShots = (...indices: readonly StorybookIndex[]): string[] =>
  [
    ...new Set(
      indices.flatMap((index) =>
        Object.values(index.entries)
          .filter(({ type, title }) => type === 'story' && title.startsWith(FRAMES))
          .map(({ id }) => id),
      ),
    ),
  ].sort();
