import { describe, expect, it } from 'vitest';
import { ICONS } from '../web/components/rebased/icon';
import { sourcesOf } from './tree';

const REBASED = 'src/web/components/rebased/';
const markup = sourcesOf('web').filter(({ name }) => /\.(vue|astro)$/.test(name) && !name.startsWith(REBASED));

const ARTWORK = new Set([
  'src/web/components/Tanuki.astro',
  'src/web/overview/RebasedTitle.astro',
  'src/web/index/GitLabRebasedStory.vue',
  'src/web/impact/GitLabNetworkGraph.vue',
]);

describe('the Rebased icon and button', () => {
  it('leave inline SVG to artwork, every icon coming from the @gitlab/svgs sprite', () => {
    expect(
      markup.filter(({ name, source }) => !ARTWORK.has(name) && /<svg\b/.test(source)).map(({ name }) => name),
    ).toEqual([]);
  });

  it('name only icons ICONS lists, Astro templates having no type check', () => {
    const named = markup.flatMap(({ source }) =>
      [...source.matchAll(/<Rebased(?:Icon|Button)\b[^>]*?\s(?:name|icon)="([^"]+)"/gs)].map(([, name]) => name),
    );
    expect(named.filter((name) => !(ICONS as readonly string[]).includes(name))).toEqual([]);
  });

  it('style nothing with GitLab’s button tokens by hand', () => {
    expect(markup.filter(({ source }) => source.includes('--gl-button-')).map(({ name }) => name)).toEqual([]);
  });
});
