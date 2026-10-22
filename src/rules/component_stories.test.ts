import { describe, expect, it } from 'vitest';
import { filesOf } from './tree';

const A_COMPONENT = /\.vue$/;

const withoutStories = (names: readonly string[]): string[] =>
  names.filter((name) => A_COMPONENT.test(name) && !names.includes(name.replace(A_COMPONENT, '.stories.ts')));

const underComponentDirectories = (): string[] =>
  [...filesOf('service'), ...filesOf('web')]
    .map(({ name }) => name)
    .filter((name) => name.startsWith('src/service/') || /^src\/web\/components\/Rebased[A-Z]\w*\//.test(name));

describe('a component with stories', () => {
  it('is every component in the service and in the Rebased design system', () => {
    const names = underComponentDirectories();

    expect(names.filter((name) => A_COMPONENT.test(name)).length).toBeGreaterThan(10);
    expect(
      withoutStories(names),
      'Storybook is where a change to a component is checked by eye: write a .stories.ts beside each of these, naming it as its component.',
    ).toEqual([]);
  });

  it.each([
    ['one with stories beside it', ['src/service/a/Card.vue', 'src/service/a/Card.stories.ts'], []],
    ['one without', ['src/service/a/Card.vue', 'src/service/a/card.ts'], ['src/service/a/Card.vue']],
    ['one whose stories sit elsewhere', ['src/service/a/Card.vue', 'src/service/b/Card.stories.ts'], ['src/service/a/Card.vue']], // biome-ignore format: one case a line
    ['stories with no component', ['src/service/a/Card.stories.ts'], []],
  ])('reads %s', (_case, files, expected) => {
    expect(withoutStories(files)).toEqual(expected);
  });
});
