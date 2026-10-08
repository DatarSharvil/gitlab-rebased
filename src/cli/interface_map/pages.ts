import { dirname, join } from 'node:path/posix';

export type Bound =
  | { readonly path: readonly string[] }
  | { readonly projection: string; readonly module: string }
  | { readonly entries: ReadonlyMap<string, Bound> };

export type ModuleSources = (module: string) => string | undefined;

interface Handed {
  readonly binding: string;
  readonly path: readonly string[];
}

interface ComponentProps {
  readonly component: string;
  readonly module?: string;
  /** Astro serialises an island's props into the HTML, which is where a selection becomes published text. */
  readonly hydrated: boolean;
  readonly handed: readonly Handed[];
  readonly unfollowed: readonly string[];
}

export interface PageWiring {
  readonly bindings: ReadonlyMap<string, Bound>;
  readonly components: readonly ComponentProps[];
}

const split = (source: string): [string, string] => {
  const fence = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);

  return fence ? [fence[1], source.slice(fence.index + fence[0].length)] : ['', source];
};

const IMPORT = /\bimport\s*(?:type\s*)?\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"]/g;

const DEFAULT_IMPORT = /\bimport\s+(\w+)\s+from\s*['"]([^'"]+)['"]/g;

const imported = (page: string, frontmatter: string): Map<string, string> =>
  new Map([
    ...[...frontmatter.matchAll(IMPORT)].flatMap(([, names, specifier]) =>
      names
        .split(',')
        .map(
          (name) =>
            name
              .trim()
              .split(/\s+as\s+/)
              .at(-1) ?? '',
        )
        .filter((name) => name !== '' && name !== 'type')
        .map((name) => [name, join(dirname(page), specifier)] as [string, string]),
    ),
    ...[...frontmatter.matchAll(DEFAULT_IMPORT)].map(
      ([, name, specifier]) => [name, join(dirname(page), specifier)] as [string, string],
    ),
  ]);

const BINDING = /\bconst\s+(\{[^}]*\}|\w+)\s*=\s*([^;]+);/g;

const READER = /^await\s+readPublishedData\(\s*\)$/;

const HANDED_OVER = /^Astro\.props$/;

const THE_PAGE_DATA = 'data';

const ITS_PAGE_DATA = /\btype\s+Props\s*=\s*PageView<\s*typeof\s+(\w+)\s*>/;

const DESTRUCTURED = /^(\w+)(?:\s*:\s*(\w+))?$/;

const CALL = /^(\w+)\s*\(\s*([\s\S]+?)\s*\)$/;

const PAGE_DATA_FUNCTION =
  /\bexport\s+const\s+(\w+)\s*=\s*\(\s*(\w+)\s*:\s*PublishedData\s*\)\s*=>\s*\(\{([^}]*)\}\);/g;

const ENTRY = /^(\w+)\s*:\s*(.+)$/;

const exports = (source: string, name: string): boolean => new RegExp(`\\bexport\\s+const\\s+${name}\\b`).test(source);

const entriesIn = (module: string, source: string, name: string): Map<string, Bound> | undefined => {
  const modules = imported(module, source);
  const defined = [...source.matchAll(PAGE_DATA_FUNCTION)].find(([, called]) => called === name);

  if (defined === undefined) return undefined;
  const [, , report, body] = defined;
  const entries = new Map<string, Bound>();

  for (const entry of body.split(',')) {
    const [, key, value] = ENTRY.exec(entry.trim()) ?? [];

    if (key === undefined) continue;
    const path = new RegExp(`^${report}((?:\\.\\w+)+)$`).exec(value);
    const call = CALL.exec(value);

    if (path) entries.set(key, { path: path[1].split('.').slice(1) });
    else if (call && call[2] === report && (modules.has(call[1]) || exports(source, call[1]))) {
      entries.set(key, { projection: call[1], module: modules.get(call[1]) ?? module });
    }
  }
  return entries;
};

const bindingsIn = (
  modules: ReadonlyMap<string, string>,
  frontmatter: string,
  sources: ModuleSources,
): Map<string, Bound> => {
  const bindings = new Map<string, Bound>();
  const pageData = (name: string | undefined): Bound | undefined => {
    const module = name === undefined ? undefined : modules.get(name);
    const source = module === undefined ? undefined : sources(module);
    const entries = source === undefined ? undefined : entriesIn(module as string, source, name as string);

    return entries && { entries };
  };

  const isReader = (expression: string): boolean => {
    const bound = bindings.get(expression.trim());

    return READER.test(expression.trim()) || (bound !== undefined && 'path' in bound && bound.path.length === 0);
  };

  for (const [, target, expression] of frontmatter.matchAll(BINDING)) {
    const call = CALL.exec(expression.trim());
    const off = /^(\w+)\.(\w+)$/.exec(expression.trim());

    if (target.startsWith('{') && isReader(expression)) {
      for (const entry of target.slice(1, -1).split(',')) {
        const taken = DESTRUCTURED.exec(entry.trim());
        if (taken) bindings.set(taken[2] ?? taken[1], { path: [taken[1]] });
      }
    } else if (target.startsWith('{') && HANDED_OVER.test(expression.trim())) {
      const handed = pageData(ITS_PAGE_DATA.exec(frontmatter)?.[1]);

      for (const entry of target.slice(1, -1).split(',')) {
        const taken = DESTRUCTURED.exec(entry.trim());
        if (taken?.[1] === THE_PAGE_DATA && handed) bindings.set(taken[2] ?? taken[1], handed);
      }
    } else if (target.startsWith('{')) {
    } else if (isReader(expression)) {
      bindings.set(target, { path: [] });
    } else if (off && isReader(off[1])) {
      bindings.set(target, { path: [off[2]] });
    } else if (call && modules.has(call[1]) && isReader(call[2])) {
      bindings.set(target, pageData(call[1]) ?? { projection: call[1], module: modules.get(call[1]) as string });
    }
  }

  return bindings;
};

const COMPONENT = /<([A-Z][A-Za-z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)\/?>/g;

const SPREAD = /\{\s*\.\.\.\s*([^}]*?)\s*\}/g;
const EXPRESSION = /[\w:-]+=\{\s*([^}]*?)\s*\}/g;

const pathOf = (expression: string): Handed | undefined => {
  const reference = /^(\w+)((?:\.\w+)*)$/.exec(expression);

  return reference ? { binding: reference[1], path: reference[2].split('.').filter((key) => key !== '') } : undefined;
};

const AN_IDENTIFIER = /[A-Za-z_$][\w$]*/g;

const opened = (attributes: string): number => (attributes.match(/\{/g) ?? []).length;
const closed = (attributes: string): number => (attributes.match(/\}/g) ?? []).length;

const valuesIn = (attributes: string): { expression: string; of?: Handed }[] =>
  [...attributes.matchAll(SPREAD), ...attributes.matchAll(EXPRESSION)].map(([, expression]) => ({
    expression,
    of: pathOf(expression),
  }));

const componentsIn = (
  body: string,
  bindings: ReadonlyMap<string, Bound>,
  modules: ReadonlyMap<string, string>,
): ComponentProps[] =>
  [...body.matchAll(COMPONENT)].map(([, component, attributes]) => {
    const values = valuesIn(attributes);
    const followed = ({ of: handed }: { of?: Handed }): boolean => handed !== undefined && bindings.has(handed.binding);

    return {
      component,
      module: modules.get(component),
      hydrated: /\bclient:/.test(attributes),
      handed: values.filter(followed).map(({ of }) => of as Handed),
      unfollowed: [
        ...values
          .filter((value) => !followed(value))
          .filter(({ expression }) => [...expression.matchAll(AN_IDENTIFIER)].some(([name]) => bindings.has(name)))
          .map(({ expression }) => `\`${expression}\` names something the page bound`),
        ...(opened(attributes) === closed(attributes) ? [] : ['its attributes end inside a prop']),
      ],
    };
  });

export const readPage = (page: string, source: string, sources: ModuleSources): PageWiring => {
  const [frontmatter, body] = split(source);
  const modules = imported(page, frontmatter);
  const bindings = bindingsIn(modules, frontmatter, sources);

  return { bindings, components: componentsIn(body, bindings, modules) };
};
