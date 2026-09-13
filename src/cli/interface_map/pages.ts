import { dirname, join } from 'node:path/posix';

/**
 * What a page bound a name to: the published data or a path into it, or the result of handing that
 * data to a projection. Nothing else on a page reaches the published files, so nothing else is
 * bound here.
 */
export type Bound = { readonly path: readonly string[] } | { readonly projection: string; readonly module: string };

/** One expression a component was handed: a binding, and the path taken off it. */
export interface Handed {
  readonly binding: string;
  readonly path: readonly string[];
}

export interface ComponentProps {
  readonly component: string;
  /**
   * Whether a `client:` directive makes it an island. Astro serialises an island's props into the
   * HTML, so an island is where a projection stops being a selection and becomes published text.
   */
  readonly hydrated: boolean;
  /** What it was handed of the published data, in the order the tag names it. */
  readonly handed: readonly Handed[];
  /**
   * Every reason this tag was read short: a prop naming something the page bound that could not be
   * followed — a nested object literal, an optional chain, a call — or attributes that ended inside
   * one. Reported rather than dropped, because a prop the map does not follow is published data the
   * map says nothing about, which is the one thing it must not do.
   */
  readonly unfollowed: readonly string[];
}

/** How one page is wired: what it bound the published data to, and what it handed each tag. */
export interface PageWiring {
  readonly bindings: ReadonlyMap<string, Bound>;
  readonly components: readonly ComponentProps[];
}

/** The fence at the top of a page, where it reads its data, and the body below, where it hands it on. */
const split = (source: string): [string, string] => {
  const fence = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);

  return fence ? [fence[1], source.slice(fence.index + fence[0].length)] : ['', source];
};

/** A named import, however many lines its brace list is spread over. A type cannot be called, so it is not one. */
const IMPORT = /\bimport\s*\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"]/g;

/** Every name a page imported, against the module it came from, resolved as a path from the root. */
const imported = (page: string, frontmatter: string): Map<string, string> =>
  new Map(
    [...frontmatter.matchAll(IMPORT)].flatMap(([, names, specifier]) =>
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
  );

/** A binding, with whatever it was bound to up to the semicolon: no expression here holds one. */
const BINDING = /\bconst\s+(\{[^}]*\}|\w+)\s*=\s*([^;]+);/g;

/**
 * The reader, called for on the spot. Anchored, so a projection handed the reader is a projection
 * rather than a second name for the whole of the published data.
 */
const READER = /^await\s+readPublishedData\(\s*\)$/;

/** `a: b` or `a`, which is how a page takes one file out of the reader. */
const DESTRUCTURED = /^(\w+)(?:\s*:\s*(\w+))?$/;

/** A projection is a function a page imported and handed the published data to. */
const CALL = /^(\w+)\s*\(\s*([\s\S]+?)\s*\)$/;

const bindingsIn = (page: string, frontmatter: string): Map<string, Bound> => {
  const modules = imported(page, frontmatter);
  const bindings = new Map<string, Bound>();

  /** Whether an expression is the published data: the reader itself, or a name already bound to it. */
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
    } else if (target.startsWith('{')) {
    } else if (isReader(expression)) {
      bindings.set(target, { path: [] });
    } else if (off && isReader(off[1])) {
      bindings.set(target, { path: [off[2]] });
    } else if (call && modules.has(call[1]) && isReader(call[2])) {
      bindings.set(target, { projection: call[1], module: modules.get(call[1]) as string });
    }
  }

  return bindings;
};

/** A component, which in Astro is a capitalised tag. Its attributes hold no `>` outside a quoted value. */
const COMPONENT = /<([A-Z][A-Za-z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)\/?>/g;

/**
 * The two ways a tag is given a value rather than a literal: spread whole, or given a prop of its
 * own. Both take whatever is written between the braces rather than the one spelling this can
 * follow, because a spelling it cannot follow is the thing it most has to notice.
 */
const SPREAD = /\{\s*\.\.\.\s*([^}]*?)\s*\}/g;
const EXPRESSION = /[\w:-]+=\{\s*([^}]*?)\s*\}/g;

/** A binding and the keys taken off it, or nothing for an expression that starts anywhere else. */
const pathOf = (expression: string): Handed | undefined => {
  const reference = /^(\w+)((?:\.\w+)*)$/.exec(expression);

  return reference ? { binding: reference[1], path: reference[2].split('.').filter((key) => key !== '') } : undefined;
};

/** Every name an expression mentions, which tells one this could not follow from one reaching nothing. */
const AN_IDENTIFIER = /[A-Za-z_$][\w$]*/g;

const opened = (attributes: string): number => (attributes.match(/\{/g) ?? []).length;
const closed = (attributes: string): number => (attributes.match(/\}/g) ?? []).length;

/**
 * Every value a tag is given, spreads first and then the named props. One list, because a spread
 * and a prop reach a page the same way and are followed — or not followed — by the same rule.
 */
const valuesIn = (attributes: string): { expression: string; of?: Handed }[] =>
  [...attributes.matchAll(SPREAD), ...attributes.matchAll(EXPRESSION)].map(([, expression]) => ({
    expression,
    of: pathOf(expression),
  }));

const componentsIn = (body: string, bindings: ReadonlyMap<string, Bound>): ComponentProps[] =>
  [...body.matchAll(COMPONENT)].map(([, component, attributes]) => {
    const values = valuesIn(attributes);
    const followed = ({ of: handed }: { of?: Handed }): boolean => handed !== undefined && bindings.has(handed.binding);

    return {
      component,
      hydrated: /\bclient:/.test(attributes),
      handed: values.filter(followed).map(({ of }) => of as Handed),
      // A value naming none of the page's bindings reaches no published data — `import.meta.env` is
      // on every page. One that names a binding and still did not resolve is what this reports:
      // published data going somewhere, in a spelling nothing here reads.
      unfollowed: [
        ...values
          .filter((value) => !followed(value))
          .filter(({ expression }) => [...expression.matchAll(AN_IDENTIFIER)].some(([name]) => bindings.has(name)))
          .map(({ expression }) => `\`${expression}\` names something the page bound`),
        // A tag is read up to the first `>` outside a quoted value, so one inside a prop ends it
        // early and takes every prop after it. A brace left open is what that looks like from here.
        ...(opened(attributes) === closed(attributes) ? [] : ['its attributes end inside a prop']),
      ],
    };
  });

/**
 * What one page reads and what it hands on, read off its text.
 *
 * The two halves are what the map's consumer column is built from: the fence says which projection
 * or which file a name stands for, and the body says which island is given it. A page is the only
 * place the two meet — a projection module names no island, and an island names no page.
 */
export const readPage = (page: string, source: string): PageWiring => {
  const [frontmatter, body] = split(source);
  const bindings = bindingsIn(page, frontmatter);

  return { bindings, components: componentsIn(body, bindings) };
};
