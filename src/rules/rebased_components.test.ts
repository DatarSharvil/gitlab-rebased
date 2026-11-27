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
  'src/web/dashboard/activity/ContributionHeatmap.vue',
  'src/web/index/game/GameLockup.vue',
]);

const THIRD_PARTY = new Set(['src/service/measuring/CookiePreferences.astro']);

const classLists = (source: string) => [...source.matchAll(/\bclass="([^"]*)"/g)].map(([, list]) => list);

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

const CONTROL =
  /^src\/web\/components\/rebased\/(?:Rebased(?:Button|FormSelect|DisclosureDropdown|Toggle|SegmentedControl|Badge|TextField)\.vue|button\.ts|disclosureDropdown\.ts)$/;

const controls = sourcesOf('web').filter(({ name }) => CONTROL.test(name));

const PAJAMAS_LOOK =
  /--gl-(?:button|badge|toggle-switch|dropdown|control)-|\bgl-(?:bg|border)-(?:control|dropdown)\b|\bgl-rounded-(?!none\b)/;

const REDEFINED = /(?:^|[\s{;'"[])--gl-[\w-]+['"]?\s*:/m;

const storybook = ({ name }: { name: string }) => name.startsWith('.storybook/');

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
    drawn: 'a control on a service page',
    handBuilt: (source, name) => name.startsWith('src/service/') && !THIRD_PARTY.has(name) && /<button\b/.test(source),
  },
  {
    component: 'RebasedButton',
    drawn: 'GitLab’s button tokens',
    handBuilt: (source) => source.includes('--gl-button-'),
  },
  {
    component: 'RebasedCard',
    drawn: 'a box on the tile surface, or a filled, bordered, rounded one padded like a card, a popover’s shadow aside',
    handBuilt: (source) => classLists(source).some((list) => /\bbg-tile(?:-raised)?\b/.test(list) || card(list)),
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
    drawn: 'a tile’s figure',
    handBuilt: (source) => classLists(source).some((list) => /\btile-figure\b/.test(list)),
  },
  {
    component: 'RebasedTextField',
    drawn: 'a field to type in',
    handBuilt: (source) => /<textarea\b/.test(source) || /<input\b(?![^>]*\btype="hidden")/.test(source),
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

  it('leave a link’s look to the kit, not to Pajamas’ link colour', () => {
    expect(
      markup
        .filter(({ name, source }) => !THIRD_PARTY.has(name) && /\bgl-text-link\b/.test(source))
        .map(({ name }) => name),
      'These draw a link in Pajamas’ look. Use a tertiary <RebasedButton> with href, or the kit-link class for a link in running text.',
    ).toEqual([]);
  });

  it('draw every control in the kit’s style, from none of Pajamas’ component tokens and with no rounded corner', () => {
    expect(
      controls.filter(({ source }) => PAJAMAS_LOOK.test(source)).map(({ name }) => name),
      'These draw a control in Pajamas’ look. Draw it from the --kit-* values in src/web/styles/kit.css, square.',
    ).toEqual([]);
  });

  it('redefine no GitLab token, the look coming from our own classes and values', () => {
    expect(
      [...sourcesOf('web'), ...sourcesOf('service'), ...sourcesOf('written').filter(storybook)]
        .filter(({ source }) => REDEFINED.test(source))
        .map(({ name }) => name),
      'These set a --gl-* custom property. Set a --kit-* one in src/web/styles/kit.css instead.',
    ).toEqual([]);
  });

  it('unbox a card or set a stat on hairlines only on the dashboard', () => {
    expect(
      markup
        .filter(
          ({ name, source }) =>
            !name.startsWith('src/web/dashboard/') &&
            /\bvariant="'?(?:unboxed|hairline)'?"|'(?:unboxed|hairline)'\)|\bhairline-(?:grid|cell)\b/.test(source),
        )
        .map(({ name }) => name),
      'These draw a card unboxed or a stat on hairlines off the dashboard. Leave the card and stat their tile.',
    ).toEqual([]);
  });

  it('name only icons ICONS lists, Astro templates having no type check', () => {
    const named = markup.flatMap(({ source }) =>
      [...source.matchAll(/<Rebased(?:Icon|Button)\b[^>]*?\s(?:name|icon)="([^"]+)"/gs)].map(([, name]) => name),
    );
    expect(named.filter((name) => !(ICONS as readonly string[]).includes(name))).toEqual([]);
  });
});
