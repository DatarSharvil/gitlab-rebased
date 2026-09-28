import { dirname, join } from 'node:path/posix';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { filesOf, type SourceFile, sourcesOf } from './tree';

const webAndService = (): readonly SourceFile[] => [...sourcesOf('web'), ...sourcesOf('service')];

const SINKS: readonly (readonly [string, RegExp])[] = [
  ['v-html', /\bv-html\b/],
  ['set:html', /\bset:html\b/],
  ['innerHTML', /\binnerHTML\b/],
  ['outerHTML', /\bouterHTML\b/],
  ['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
  ['document.write', /\bdocument\s*\.\s*write(?:ln)?\b/],
];

const sinksIn = (source: string): string[] => SINKS.filter(([, pattern]) => pattern.test(source)).map(([sink]) => sink);

const TOOLTIP = 'src/web/components/tooltip.ts';
const CHARTS = 'src/web/components/charts.ts';

const ESCAPING: Record<string, string> = {
  html: TOOLTIP,
  cycleTimeTooltip: TOOLTIP,
  averageCycleTimeTooltip: TOOLTIP,
  axisTooltip: CHARTS,
};

const SCRIPT = /<script\b[^>]*>([\s\S]*?)<\/script>/g;

const scriptsIn = ({ name, source }: Pick<SourceFile, 'name' | 'source'>): string[] => {
  if (name.endsWith('.vue')) return [...source.matchAll(SCRIPT)].map(([, script]) => script);
  return name.endsWith('.ts') ? [source] : [];
};

const moduleAt = (specifier: string, from: string): string => {
  if (specifier.startsWith('~/')) return `src/${specifier.slice(2)}.ts`;
  return specifier.startsWith('.') ? `${join(dirname(from), specifier)}.ts` : specifier;
};

const escapingIn = (file: ts.SourceFile, name: string): Set<string> => {
  const found = new Set<string>();

  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const bindings = statement.importClause?.namedBindings;

    if (bindings === undefined || !ts.isNamedImports(bindings)) continue;
    for (const { name: local, propertyName } of bindings.elements) {
      const imported = propertyName?.getText(file) ?? local.text;

      if (ESCAPING[imported] === moduleAt(statement.moduleSpecifier.text, name)) found.add(local.text);
    }
  }
  return found;
};

type AFunction = ts.ArrowFunction | ts.FunctionExpression | ts.MethodDeclaration;

const returnsOf = (fn: AFunction): ts.Expression[] => {
  if (fn.body === undefined) return [];
  if (!ts.isBlock(fn.body)) return [fn.body];
  const found: ts.Expression[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isFunctionLike(node)) return;
    if (ts.isReturnStatement(node) && node.expression !== undefined) found.push(node.expression);
    ts.forEachChild(node, visit);
  };

  ts.forEachChild(fn.body, visit);
  return found;
};

const escapes = (expression: ts.Expression, escaping: Set<string>): boolean => {
  if (ts.isParenthesizedExpression(expression)) return escapes(expression.expression, escaping);
  if (ts.isConditionalExpression(expression)) {
    return escapes(expression.whenTrue, escaping) && escapes(expression.whenFalse, escaping);
  }
  if (ts.isTaggedTemplateExpression(expression)) {
    return ts.isIdentifier(expression.tag) && escaping.has(expression.tag.text);
  }
  return (
    ts.isCallExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    escaping.has(expression.expression.text)
  );
};

const aFunction = (node: ts.Node): node is AFunction =>
  ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isMethodDeclaration(node);

const formatterEscapes = (formatter: ts.ObjectLiteralElementLike, escaping: Set<string>): boolean => {
  const fn = ts.isPropertyAssignment(formatter) ? formatter.initializer : formatter;
  const returned = aFunction(fn) ? returnsOf(fn) : [];

  return returned.length > 0 && returned.every((expression) => escapes(expression, escaping));
};

const named = (element: ts.ObjectLiteralElementLike, name: string): boolean =>
  element.name !== undefined && (ts.isIdentifier(element.name) || ts.isStringLiteral(element.name))
    ? element.name.text === name
    : false;

interface Formatter {
  readonly at: string;
  readonly escapes: boolean;
}

const tooltipFormattersIn = (given: Pick<SourceFile, 'name' | 'source'>): Formatter[] =>
  scriptsIn(given).flatMap((script) => {
    const file = ts.createSourceFile(given.name, script, ts.ScriptTarget.Latest, true);
    const escaping = escapingIn(file, given.name);
    const found: Formatter[] = [];
    const visit = (node: ts.Node): void => {
      if (ts.isPropertyAssignment(node) && named(node, 'tooltip') && ts.isObjectLiteralExpression(node.initializer)) {
        for (const formatter of node.initializer.properties.filter((element) => named(element, 'formatter'))) {
          const line = file.getLineAndCharacterOfPosition(formatter.getStart(file)).line + 1;

          found.push({ at: `${given.name}:${line}`, escapes: formatterEscapes(formatter, escaping) });
        }
      }
      ts.forEachChild(node, visit);
    };

    visit(file);
    return found;
  });

describe('the markup the web app and the service write', () => {
  it('no page writes HTML from a string', () => {
    const found = webAndService().flatMap(({ name, source }) => sinksIn(source).map((sink) => `${name}: ${sink}`));

    expect(webAndService().length).toBeGreaterThan(100);
    expect(
      found,
      `A report's text is written by whoever sent it, and a sink parses it as markup. Render it as text: {{ }} in a component, { } in Astro, textContent in a script. A chart tooltip is markup by design, and is built with \`html\` from ${TOOLTIP}.`,
    ).toEqual([]);
  });

  it('every chart tooltip escapes what it interpolates', () => {
    const formatters = webAndService().flatMap(tooltipFormattersIn);

    expect(formatters.length).toBeGreaterThan(10);
    expect(
      formatters.filter(({ escapes: escaped }) => !escaped).map(({ at }) => at),
      `ECharts writes what a tooltip formatter returns as HTML. Return an \`html\` template imported from ${TOOLTIP}, or a call to a helper named in ESCAPING in this file, from every branch. A helper joins ESCAPING only with a test beside it that shows an injection escaped.`,
    ).toEqual([]);
  });

  it.each(Object.entries(ESCAPING))('finds %s exported from %s, and tested beside it', (helper, module) => {
    const sourceOf = (wanted: string): string => filesOf('web').find(({ name }) => name === wanted)?.source ?? '';

    expect(sourceOf(module)).toMatch(new RegExp(`export const ${helper}\\b`));
    expect(sourceOf(module.replace(/\.ts$/, '.test.ts'))).toMatch(new RegExp(`\\b${helper}\\b`));
  });

  it.each([
    ['v-html', '<p v-html="report.bio" />', ['v-html']],
    ['set:html', '<Fragment set:html={bio} />', ['set:html']],
    ['innerHTML', 'node.innerHTML = bio;', ['innerHTML']],
    ['innerHTML bound as a property', '<div :innerHTML="bio" />', ['innerHTML']],
    ['outerHTML', 'node.outerHTML = bio;', ['outerHTML']],
    ['insertAdjacentHTML', "node.insertAdjacentHTML('beforeend', bio);", ['insertAdjacentHTML']],
    ['document.write', 'document.write(bio);', ['document.write']],
    ['document.writeln', 'document .writeln(bio);', ['document.write']],
    ['text in a component', '<p>{{ report.bio }}</p>', []],
    ['text in Astro', '<Fragment set:text={bio} />', []],
    ['textContent', 'node.textContent = bio;', []],
  ])('finds the sink in %s', (_case, source, sinks) => {
    expect(sinksIn(source)).toEqual(sinks);
  });

  const IMPORTS =
    "import { html } from '../components/tooltip';\nimport { axisTooltip } from '~/web/components/charts';\n";

  it.each([
    ['an html template', `formatter: (p) => html\`<b>\${p.name}</b>\``, true],
    ['a helper that escapes', 'formatter: (p) => axisTooltip(asAxisRows(p), String)', true],
    ['html from every branch', `formatter: (p) => { if (p.x) return html\`a\`; return html\`\${p.name}\`; }`, true],
    ['html from both sides of a condition', `formatter: (p) => (p.x ? html\`a\` : html\`\${p.name}\`)`, true],
    ['a method returning html', `formatter(p) { return html\`\${p.name}\`; }`, true],
    ['a plain template', `formatter: (p) => \`<b>\${p.name}</b>\``, false],
    ['a string added after the tag', 'formatter: (p) => html`a` + p.name', false],
    ['one branch that is not html', `formatter: (p) => { if (p.x) return p.name; return html\`\${p.name}\`; }`, false],
    ['a template ECharts fills in', "formatter: '{b}: {c}'", false],
    ['a function named elsewhere', 'formatter: describe', false],
  ])('finds whether a tooltip formatter returning %s escapes', (_case, formatter, escaped) => {
    const source = `${IMPORTS}export const option = { tooltip: { trigger: 'axis', ${formatter} } };`;

    expect(tooltipFormattersIn({ name: 'src/web/stats/chart.ts', source })).toEqual([
      { at: 'src/web/stats/chart.ts:3', escapes: escaped },
    ]);
  });

  it.each([
    ['an html of its own', 'const html = (s) => s.join("");\n', `formatter: (p) => html\`\${p.name}\``, false],
    [
      'html imported under another name',
      "import { html as h } from './tooltip';\n",
      `formatter: (p) => h\`\${p}\``,
      true,
    ],
  ])('finds whether a tooltip formatter returning %s escapes', (_case, head, formatter, escaped) => {
    const source = `${head}export const option = { tooltip: { ${formatter} } };`;

    expect(tooltipFormattersIn({ name: 'src/web/components/chart.ts', source })).toEqual([
      { at: 'src/web/components/chart.ts:2', escapes: escaped },
    ]);
  });

  it('reads a formatter in a component’s script, and none outside a tooltip', () => {
    const source = `<script setup lang="ts">\n${IMPORTS}const option = { axisLabel: { formatter: (v) => \`\${v}\` }, tooltip: { formatter: (p) => html\`\${p}\` } };\n</script>`; // biome-ignore format: one component a line

    expect(tooltipFormattersIn({ name: 'src/web/stats/Chart.vue', source })).toEqual([
      { at: 'src/web/stats/Chart.vue:4', escapes: true },
    ]);
  });
});
