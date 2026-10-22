import { describe, expect, it } from 'vitest';
import { readPage } from './pages';

const PAGE = 'src/web/pages/code.astro';

const page = (frontmatter: string, body = ''): string => `---\n${frontmatter}\n---\n\n${body}\n`;

const NO_MODULES = () => undefined;

const bound = (frontmatter: string) => Object.fromEntries(readPage(PAGE, page(frontmatter), NO_MODULES).bindings);

const handedTo = (source: string, component: string) =>
  readPage(PAGE, source, NO_MODULES).components.find((candidate) => candidate.component === component);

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
        'const { user_details: details, run_capabilities: capabilities } = await readPublishedData();',
        { details: { path: ['user_details'] }, capabilities: { path: ['run_capabilities'] } },
      ],
      [
        'one destructured under its own name',
        'const { user_details } = await readPublishedData();',
        { user_details: { path: ['user_details'] } },
      ],
    ])('%s', (_case, frontmatter, expected) => {
      expect(bound(frontmatter)).toEqual(expected);
    });

    it('nothing, where a view was handed no page data', () => {
      expect(bound('const { year, base } = Astro.props;')).toEqual({});
    });

    it.each([
      ['a projection of a bound reader', 'const ci = ciSources(published);'],
      ['a projection of the reader itself', 'const ci = ciSources(await readPublishedData());'],
    ])('%s', (_case, call) => {
      const frontmatter = `import { ciSources } from '../projections/codeSources';\nconst published = await readPublishedData();\n${call}`;

      expect(bound(frontmatter).ci).toEqual({ projection: 'ciSources', module: 'src/web/projections/codeSources' });
    });

    it('leaves a binding that is not the published data unbound', () => {
      const frontmatter =
        "const gitlabYear = import.meta.env.PUBLIC_GITLAB_YEAR;\nconst n = other(something);\nconst s = 'x';";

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

  describe('finds what the page data it renders from was computed off', () => {
    const PAGE_DATA = 'src/web/projections/codeSources';
    const DEFINED = [
      "import type { PublishedData } from '~/cli/published_data';",
      "import { ciSources } from './ciSources';",
      'export const fileTypeSources = (data: PublishedData) => data.authored_merge_requests;',
      'export const codeData = (report: PublishedData) => ({',
      '  userInfo: report.user_info,',
      '  ci: ciSources(report),',
      '  fileTypes: fileTypeSources(report),',
      '  odd: report.user_info.username.trim(),',
      '});',
    ].join('\n');
    const modules = (module: string) => (module === PAGE_DATA ? DEFINED : undefined);
    const entriesOf = (frontmatter: string) =>
      Object.fromEntries((readPage(PAGE, page(frontmatter), modules).bindings.get('data') as { entries: Map<string, unknown> }).entries); // biome-ignore format: one read a line
    const EVERY_ENTRY = {
      userInfo: { path: ['user_info'] },
      ci: { projection: 'ciSources', module: 'src/web/projections/ciSources' },
      fileTypes: { projection: 'fileTypeSources', module: PAGE_DATA },
    };

    it('in a page that computes it off the reader', () => {
      const frontmatter = "import { codeData } from '../projections/codeSources';\nconst data = codeData(await readPublishedData());"; // biome-ignore format: one page a line

      expect(entriesOf(frontmatter)).toEqual(EVERY_ENTRY);
    });

    it('in a view it was handed to, which names the function its props are the output of', () => {
      const frontmatter = [
        "import type { codeData } from '../projections/codeSources';",
        'type Props = PageView<typeof codeData>;',
        'const { data, year, base } = Astro.props;',
      ].join('\n');

      expect(entriesOf(frontmatter)).toEqual(EVERY_ENTRY);
    });

    it('as a slice of one entry, handed to a component', () => {
      const frontmatter = "import { codeData } from '../projections/codeSources';\nconst data = codeData(await readPublishedData());"; // biome-ignore format: one page a line
      const read = readPage(PAGE, page(frontmatter, '<Panel client:only="vue" {...data.ci} />'), modules);

      expect(read.components[0]?.handed).toEqual([{ binding: 'data', path: ['ci'] }]);
    });
  });

  describe('finds what it hands each component', () => {
    const frontmatter = [
      "import { ciSources } from '../projections/codeSources';",
      'const { user_details: details, run_capabilities: capabilities } = await readPublishedData();',
      'const ci = ciSources(await readPublishedData());',
    ].join('\n');

    it.each([
      ['a projection spread whole', '<Panel client:only="vue" {...ci} />', [{ binding: 'ci', path: [] }]],
      ['a slice of one spread', '<Panel client:only="vue" {...details.users} />', [{ binding: 'details', path: ['users'] }]], // biome-ignore format: one case a line
      ['a spread of something the page did not bind', '<Panel client:only="vue" {...rest} />', []],
      ['a file handed by name', '<Panel client:only="vue" capabilities={capabilities} />', [{ binding: 'capabilities', path: [] }]], // biome-ignore format: one case a line
      [
        'a slice of one',
        '<Panel client:only="vue" issues={details.users} />',
        [{ binding: 'details', path: ['users'] }],
      ],
      ['a prop that is not published data', '<Panel client:only="vue" year={import.meta.env.PUBLIC_GITLAB_YEAR} />', []], // biome-ignore format: one case a line
      ['a literal prop', '<Panel client:only="vue" currentPage="/code" />', []],
      ['a tag broken over several lines', '<Panel\n  client:only="vue"\n  {...ci}\n  capabilities={capabilities}\n/>', [{ binding: 'ci', path: [] }, { binding: 'capabilities', path: [] }]], // biome-ignore format: one case a line
    ])('%s', (_case, body, expected) => {
      expect(handedTo(page(frontmatter, body), 'Panel')?.handed).toEqual(expected);
    });

    const names = (expression: string) => [`\`${expression}\` names something the page bound`];

    it.each([
      ['a nested object literal', '<Panel client:only="vue" wrapped={{ inner: ci }} />', names('{ inner: ci')],
      ['an optional chain', '<Panel client:only="vue" issues={details?.users} />', names('details?.users')],
      ['a call', '<Panel client:only="vue" some={pick(ci)} />', names('pick(ci)')],
      ['a ternary', '<Panel client:only="vue" either={ready ? ci : null} />', names('ready ? ci : null')],
      ['a spread of a call', '<Panel client:only="vue" {...pick(ci)} />', names('pick(ci)')],
      ['a spread of a ternary', '<Panel client:only="vue" {...(ready ? ci : details)} />', names('(ready ? ci : details)')], // biome-ignore format: one case a line
      ['a spread of an object literal', '<Panel client:only="vue" {...{ inner: ci }} />', names('{ inner: ci')],
      ['a spread of an optional chain', '<Panel client:only="vue" {...details?.users} />', names('details?.users')],
      ['a tag cut short by a `>` inside a prop', '<Panel client:only="vue" when={a > b} {...ci} />', ['its attributes end inside a prop']], // biome-ignore format: one case a line
      ['one naming nothing the page bound', '<Panel client:only="vue" year={import.meta.env.PUBLIC_GITLAB_YEAR} />', []], // biome-ignore format: one case a line
      ['what it does follow', '<Panel client:only="vue" {...ci} issues={details.users} />', []],
    ])('reports %s, which it cannot follow', (_case, body, expected) => {
      expect(handedTo(page(frontmatter, body), 'Panel')?.unfollowed).toEqual(expected);
    });

    it('says which file each component is, where the page named one', () => {
      const body = '<Panel client:only="vue" {...ci} />\n<Footer />';
      const named = `import Panel from '../code/Panel.vue';\nimport Footer from '../components/Footer/Footer.astro';\n${frontmatter}`;
      const read = readPage(PAGE, page(named, body), NO_MODULES);

      expect(read.components.map(({ component, module }) => [component, module])).toEqual([
        ['Panel', 'src/web/code/Panel.vue'],
        ['Footer', 'src/web/components/Footer/Footer.astro'],
      ]);
    });

    it('says which components Astro renders in the browser, because those are the ones that publish', () => {
      const body = '<Layout>\n<Panel client:only="vue" {...ci} />\n<Footer />\n</Layout>';
      const read = readPage(PAGE, page(frontmatter, body), NO_MODULES);

      expect(read.components.map(({ component, hydrated }) => [component, hydrated])).toEqual([
        ['Layout', false],
        ['Panel', true],
        ['Footer', false],
      ]);
    });

    it('takes the markup around them for markup', () => {
      const body = '<!-- Row 1 -->\n<section class="grid">\n<svg><path d="M10 20l4-16" /></svg>\n</section>';

      expect(readPage(PAGE, page(frontmatter, body), NO_MODULES).components).toEqual([]);
    });

    it('reads the body alone, so a component named in the fence is not one the page renders', () => {
      const body = '<Panel client:only="vue" {...ci} />';
      const named = `${frontmatter}\n// <Other capabilities={capabilities} />`;

      expect(readPage(PAGE, page(named, body), NO_MODULES).components.map(({ component }) => component)).toEqual([
        'Panel',
      ]);
    });
  });
});
