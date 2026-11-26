import { describe, expect, it } from 'vitest';
import { ICONS } from '../web/components/rebased/icon';
import { sourcesOf } from './tree';

const markup = [...sourcesOf('web'), ...sourcesOf('service')].filter(
  ({ name }) => /\.(vue|astro)$/.test(name) && !name.startsWith('src/web/components/rebased/'),
);

const ARTWORK = new Set([
  'src/web/components/EnterBar.vue',
  'src/web/components/Tanuki.astro',
  'src/web/components/readerCard/ArchetypeEmblem.vue',
  'src/web/index/game/GameLockup.vue',
]);

const classLists = (source: string) => [...source.matchAll(/\bclass="([^"]*)"/g)].map(([, list]) => list);

const subtleCards = (source: string) =>
  [...source.matchAll(/<RebasedCard\b[^>]*\bvariant="subtle"[^>]*>([\s\S]*?)<\/RebasedCard>/g)].map(([, body]) => body);

const pill = (list: string) =>
  /\bgl-rounded-(?:full|base)\b/.test(list) &&
  /\bgl-px-\d/.test(list) &&
  /\bgl-py-\d/.test(list) &&
  /\bgl-text-sm\b/.test(list);

const card = (list: string) =>
  /\bgl-border-1\b/.test(list) &&
  /\bgl-rounded-(?:lg|xl)\b/.test(list) &&
  /\bgl-bg-(?:default|subtle|feedback-\w+)\b/.test(list) &&
  /\bgl-p-[4-9]\b/.test(list) &&
  !/\bgl-shadow-/.test(list);

const track = (list: string) =>
  /\bgl-bg-strong\b/.test(list) && /\bgl-rounded-full\b/.test(list) && /\bgl-h-[1-4]\b/.test(list);

const COMPONENTS: readonly {
  component: string;
  drawn: string;
  handBuilt: (source: string, name: string) => boolean;
}[] = [
  {
    component: 'RebasedBadge',
    drawn: 'a small, padded, rounded pill of text',
    handBuilt: (source) => classLists(source).some(pill),
  },
  {
    component: 'RebasedButton',
    drawn: 'a control on the homepage',
    handBuilt: (source, name) => name.startsWith('src/web/index/') && /<button\b/.test(source),
  },
  {
    component: 'RebasedButton',
    drawn: 'GitLab’s button tokens',
    handBuilt: (source) => source.includes('--gl-button-'),
  },
  {
    component: 'RebasedCard',
    drawn: 'a filled, bordered, rounded box padded like a card, a popover’s shadow aside',
    handBuilt: (source) => classLists(source).some(card),
  },
  { component: 'RebasedFormSelect', drawn: 'a native <select>', handBuilt: (source) => /<select\b/.test(source) },
  {
    component: 'RebasedIcon',
    drawn: 'inline SVG that is not artwork',
    handBuilt: (source, name) => !ARTWORK.has(name) && /<svg\b/.test(source),
  },
  {
    component: 'RebasedProgressBar',
    drawn: 'a strong, fully rounded track a few pixels high',
    handBuilt: (source) => classLists(source).some(track),
  },
  {
    component: 'RebasedStat',
    drawn: 'a subtle card holding a 700-size figure',
    handBuilt: (source) => subtleCards(source).some((body) => /\bgl-text-700-fixed\b/.test(body)),
  },
  {
    component: 'RebasedToggle',
    drawn: 'a toggle switch',
    handBuilt: (source) => source.includes('role="switch"') || source.includes('--gl-toggle-switch-'),
  },
];

describe('the Rebased components', () => {
  it.each(COMPONENTS)('leave $drawn to <$component>', ({ component, drawn, handBuilt }) => {
    expect(
      markup.filter(({ name, source }) => handBuilt(source, name)).map(({ name }) => name),
      `These build ${drawn} by hand. Use <${component}>.`,
    ).toEqual([]);
  });

  it('name only icons ICONS lists, Astro templates having no type check', () => {
    const named = markup.flatMap(({ source }) =>
      [...source.matchAll(/<Rebased(?:Icon|Button)\b[^>]*?\s(?:name|icon)="([^"]+)"/gs)].map(([, name]) => name),
    );
    expect(named.filter((name) => !(ICONS as readonly string[]).includes(name))).toEqual([]);
  });
});
