import { describe, expect, it } from 'vitest';
import { ICONS } from '../web/components/rebased/icon';
import { markupOutsideRebased as markup } from './rebased_markup';

const ARTWORK = new Set([
  'src/web/components/Tanuki.astro',
  'src/web/index/frames/FinaleHalftone.vue',
  'src/web/index/frames/CardEmblem.vue',
  'src/web/index/frames/RoadCard.vue',
  'src/web/index/game/EnterMark.vue',
  'src/web/index/game/GameLockup.vue',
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

  it('give every control in the story a RebasedButton', () => {
    expect(
      markup
        .filter(({ name, source }) => name.startsWith('src/web/index/') && /<button\b/.test(source))
        .map(({ name }) => name),
      'Build the control from RebasedButton.',
    ).toEqual([]);
  });

  it('style nothing with GitLab’s button tokens by hand', () => {
    expect(markup.filter(({ source }) => source.includes('--gl-button-')).map(({ name }) => name)).toEqual([]);
  });
});
