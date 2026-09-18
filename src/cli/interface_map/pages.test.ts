import { describe, expect, it } from 'vitest';
import { wiring } from './map';
import { readPage } from './pages';

const PAGE = 'src/web/pages/code.astro';

const page = (frontmatter: string, body = ''): string => `---\n${frontmatter}\n---\n\n${body}\n`;

const bound = (frontmatter: string) => Object.fromEntries(readPage(PAGE, page(frontmatter)).bindings);

const handedTo = (source: string, component: string) =>
  readPage(PAGE, source).components.find((candidate) => candidate.component === component);

describe('reading a page', () => {
  describe('finds what it bound the published data to', () => {
    it.each([
      ['the whole of it', 'const published = await readPublishedData();', { published: { path: [] } }],
      [
        'one file off a bound reader',
        'const published = await readPublishedData();\nconst capabilities = published.run_capabilities;',
        { published: { path: [] }, capabilities: { path: ['run_capabilities'] } },
      ],
      [
        'two files destructured out of the reader',
        'const { network_graph: graph, run_capabilities: capabilities } = await readPublishedData();',
        { graph: { path: ['network_graph'] }, capabilities: { path: ['run_capabilities'] } },
      ],
      [
        'one destructured under its own name',
        'const { user_details } = await readPublishedData();',
        { user_details: { path: ['user_details'] } },
      ],
    ])('%s', (_case, frontmatter, expected) => {
      expect(bound(frontmatter)).toEqual(expected);
    });

    // A view is handed the report a page read, so its props are where it comes by one. Taken off
    // `Astro.props` and nowhere else: a view that read one for itself would read the fork owner's.
    it.each([
      ['the report a page handed it', 'const { report } = Astro.props;', { report: { path: [] } }],
      ['it under a name of its own', 'const { report: published } = Astro.props;', { published: { path: [] } }],
      [
        'it beside the rest of what it was handed',
        'const { report, year, base } = Astro.props;',
        { report: { path: [] } },
      ],
      ['nothing, where it was handed no report', 'const { year, base } = Astro.props;', {}],
    ])('%s', (_case, frontmatter, expected) => {
      expect(bound(frontmatter)).toEqual(expected);
    });

    it.each([
      ['a projection of a bound reader', 'const ci = ciSources(published);'],
      ['a projection of the reader itself', 'const ci = ciSources(await readPublishedData());'],
    ])('%s', (_case, call) => {
      const frontmatter = `import { ciSources } from '../projections/codeSources';\nconst published = await readPublishedData();\n${call}`;

      expect(bound(frontmatter).ci).toEqual({ projection: 'ciSources', module: 'src/web/projections/codeSources' });
    });

    it('leaves a binding that is not the published data unbound', () => {
      const frontmatter = "const gitlabYear = import.meta.env.PUBLIC_GITLAB_YEAR;\nconst n = other(something);\nconst s = 'x';"; // prettier-ignore

      expect(bound(frontmatter)).toEqual({});
    });

    it('resolves a projection imported across several lines, as one page spells it', () => {
      const frontmatter = [
        "import {\n  activitySources,\n  languageSources,\n} from '../projections/insightSources';",
        'const published = await readPublishedData();',
        'const languages = languageSources(published);',
      ].join('\n');

      expect(bound(frontmatter).languages).toEqual({
        projection: 'languageSources',
        module: 'src/web/projections/insightSources',
      });
    });
  });

  describe('finds what it hands each component', () => {
    const frontmatter = [
      "import { ciSources } from '../projections/codeSources';",
      'const { network_graph: graph, run_capabilities: capabilities } = await readPublishedData();',
      'const ci = ciSources(await readPublishedData());',
    ].join('\n');

    it.each([
      ['a projection spread whole', '<Panel client:only="vue" {...ci} />', [{ binding: 'ci', path: [] }]],
      ['a slice of one spread', '<Panel client:only="vue" {...graph.issues} />', [{ binding: 'graph', path: ['issues'] }]], // prettier-ignore
      ['a spread of something the page did not bind', '<Panel client:only="vue" {...rest} />', []],
      ['a file handed by name', '<Panel client:only="vue" capabilities={capabilities} />', [{ binding: 'capabilities', path: [] }]], // prettier-ignore
      ['a slice of one', '<Panel client:only="vue" issues={graph.issues} />', [{ binding: 'graph', path: ['issues'] }]],
      ['a prop that is not published data', '<Panel client:only="vue" year={import.meta.env.PUBLIC_GITLAB_YEAR} />', []], // prettier-ignore
      ['a literal prop', '<Panel client:only="vue" currentPage="/code" />', []],
      ['a tag broken over several lines', '<Panel\n  client:only="vue"\n  {...ci}\n  capabilities={capabilities}\n/>', [{ binding: 'ci', path: [] }, { binding: 'capabilities', path: [] }]], // prettier-ignore
    ])('%s', (_case, body, expected) => {
      expect(handedTo(page(frontmatter, body), 'Panel')?.handed).toEqual(expected);
    });

    // Reported rather than dropped: a page written slightly differently would otherwise fall outside the map.
    const names = (expression: string) => [`\`${expression}\` names something the page bound`];

    it.each([
      ['a nested object literal', '<Panel client:only="vue" wrapped={{ inner: ci }} />', names('{ inner: ci')],
      ['an optional chain', '<Panel client:only="vue" issues={graph?.issues} />', names('graph?.issues')],
      ['a call', '<Panel client:only="vue" some={pick(ci)} />', names('pick(ci)')],
      ['a ternary', '<Panel client:only="vue" either={ready ? ci : null} />', names('ready ? ci : null')],
      // A spread the map cannot follow publishes exactly as much as a prop it cannot follow.
      ['a spread of a call', '<Panel client:only="vue" {...pick(ci)} />', names('pick(ci)')],
      ['a spread of a ternary', '<Panel client:only="vue" {...(ready ? ci : graph)} />', names('(ready ? ci : graph)')], // prettier-ignore
      ['a spread of an object literal', '<Panel client:only="vue" {...{ inner: ci }} />', names('{ inner: ci')],
      ['a spread of an optional chain', '<Panel client:only="vue" {...graph?.issues} />', names('graph?.issues')],
      // Read up to the first `>` outside a quote, so this stops at `when={a ` and never sees the prop after it.
      ['a tag cut short by a `>` inside a prop', '<Panel client:only="vue" when={a > b} {...ci} />', ['its attributes end inside a prop']], // prettier-ignore
      ['one naming nothing the page bound', '<Panel client:only="vue" year={import.meta.env.PUBLIC_GITLAB_YEAR} />', []], // prettier-ignore
      ['what it does follow', '<Panel client:only="vue" {...ci} issues={graph.issues} />', []],
    ])('reports %s, which it cannot follow', (_case, body, expected) => {
      expect(handedTo(page(frontmatter, body), 'Panel')?.unfollowed).toEqual(expected);
    });

    // Which file a component is, so a component the walk reads for itself can be told from one it
    // cannot: what the first was handed is accounted for where its own props are the bindings.
    it('says which file each component is, where the page named one', () => {
      const body = '<Panel client:only="vue" {...ci} />\n<Footer />';
      const named = `import Panel from '../code/Panel.vue';\nimport Footer from '../components/Footer.astro';\n${frontmatter}`;
      const read = readPage(PAGE, page(named, body));

      expect(read.components.map(({ component, module }) => [component, module])).toEqual([
        ['Panel', 'src/web/code/Panel.vue'],
        ['Footer', 'src/web/components/Footer.astro'],
      ]);
    });

    it('says which components Astro renders in the browser, because those are the ones that publish', () => {
      const body = '<Layout>\n<Panel client:only="vue" {...ci} />\n<Footer />\n</Layout>';
      const read = readPage(PAGE, page(frontmatter, body));

      expect(read.components.map(({ component, hydrated }) => [component, hydrated])).toEqual([
        ['Layout', false],
        ['Panel', true],
        ['Footer', false],
      ]);
    });

    it('takes the markup around them for markup', () => {
      const body = '<!-- Row 1 -->\n<section class="grid">\n<svg><path d="M10 20l4-16" /></svg>\n</section>';

      expect(readPage(PAGE, page(frontmatter, body)).components).toEqual([]);
    });

    it('reads the body alone, so a component named in the fence is not one the page renders', () => {
      const body = '<Panel client:only="vue" {...ci} />';
      const named = `${frontmatter}\n// <Other capabilities={capabilities} />`;

      expect(readPage(PAGE, page(named, body)).components.map(({ component }) => component)).toEqual(['Panel']);
    });
  });

  // The cases above are spellings; these are the pages and the views themselves.
  describe('over the wiring as it is', () => {
    const read = () => wiring().map(({ name, source }) => readPage(name, source));

    it('binds the published data on every page and every view', () => {
      expect(read().filter(({ bindings }) => bindings.size === 0)).toEqual([]);
    });

    it('finds the islands in the views, and something published in the hands of each', () => {
      const islands = read().flatMap(({ components }) => components.filter(({ hydrated }) => hydrated));

      expect(islands.length).toBeGreaterThan(15);
      expect(islands.filter(({ handed }) => handed.length === 0)).toEqual([]);
    });

    it('resolves every binding a component was handed', () => {
      const dangling = read().flatMap(({ bindings, components }) =>
        components.flatMap(({ handed }) => handed.filter(({ binding }) => !bindings.has(binding))),
      );

      expect(dangling).toEqual([]);
    });
  });
});
