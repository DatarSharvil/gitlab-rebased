import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

// Astro scopes a component's `<style>` by rewriting its selectors, and a selector naming `body` or
// `html` has nothing in that component's subtree to be scoped to — so it is emitted as written and
// applies to every page the route's stylesheet reaches. That is not a style issue. `NoReport.astro`
// styled `body` for its own chrome-less page, the route that serves a report imports it to answer
// a miss, and the rule landed on the report page too: `display: grid` there made the story's
// `w-full` resolve against a grid container, which laid the whole slideshow out at the widest box
// a browser will take and left a page that rendered nothing a reader could see. No console error,
// no failing assertion — the islands were all present and all off-screen.
//
// A page that wants the document styled says so in a class, or in a stylesheet it imports.

/** A block whose selectors Astro rewrites. `is:global` is the opt out, and the layout uses it. */
const SCOPED_STYLE = /<style(?![^>]*\bis:global\b)[^>]*>([\s\S]*?)<\/style>/g;

/** A selector for the document itself, which no component subtree contains. */
const THE_DOCUMENT = /(?:^|[{},])\s*(?:html|body)\b[^{]*\{/;

const templates = () => sourcesOf('browser').filter(({ name }) => name.endsWith('.astro'));

const stylingTheDocument = (source: string): string[] =>
  [...source.matchAll(SCOPED_STYLE)]
    .map(([, block]) => block)
    .filter((block) => THE_DOCUMENT.test(block))
    .map((block) => THE_DOCUMENT.exec(block)?.[0].trim() ?? '');

describe('a template’s own styles', () => {
  it('name neither document element, those being the selectors Astro leaves for every page to read', () => {
    const leaking = templates().flatMap(({ name, source }) =>
      stylingTheDocument(source).map((selector) => `${name}: ${selector}`),
    );

    expect(leaking).toEqual([]);
  });

  // The rule above is an absence check over a scan, and reads as met on one that read nothing.
  it('were read off every template the browser gets, the layout’s global block among them', () => {
    const read = templates();

    expect(read.length).toBeGreaterThan(10);
    expect(read.map(({ name }) => name)).toContain('src/web/layouts/Layout.astro');
    // The layout styles the document on purpose and says so, which is the exemption being used.
    expect(read.find(({ name }) => name === 'src/web/layouts/Layout.astro')?.source).toContain('<style is:global>');
  });

  // The rule passes on a detector that matches nothing. These are the spellings the templates use
  // on both sides of the distinction, and the near misses each has to leave alone.
  it.each([
    ['a body rule in a scoped block', '<style>\n  body { display: grid; }\n</style>', 1],
    ['an html rule', '<style>\n  html { overflow: hidden; }\n</style>', 1],
    ['one in a list of selectors', '<style>\n  html,\n  body {\n    margin: 0;\n  }\n</style>', 1],
    ['one nested under a media query', '<style>\n  @media (min-width: 1px) {\n    body { color: red; }\n  }\n</style>', 1], // prettier-ignore
    ['not one in a block that says it is global', '<style is:global>\n  body { margin: 0; }\n</style>', 0],
    ['not a class the document is given instead', '<style>\n  .bare { display: grid; }\n</style>', 0],
    ['not an element inside the component', '<style>\n  main { padding: 1rem; }\n</style>', 0],
    ['not a selector merely containing the word', '<style>\n  .somebody { color: red; }\n</style>', 0],
    ['not one in prose above the block', '<!-- body is styled by the layout -->\n<style>\n  main { margin: 0; }\n</style>', 0], // prettier-ignore
  ])('finds %s', (_case, source, expected) => {
    expect(stylingTheDocument(source)).toHaveLength(expected);
  });
});
