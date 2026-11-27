import type { AstroGlobal } from 'astro';

export type AstroPolicy = NonNullable<AstroGlobal['csp']>;

type Entry =
  | string
  | { readonly resource: string; readonly kind: string }
  | { readonly hash: string; readonly kind: string };

export interface RecordedPolicy extends AstroPolicy {
  readonly record: string;
}

const sourceOf = (entry: Entry): string =>
  typeof entry === 'string' ? entry : `${entry.kind}:${'hash' in entry ? entry.hash : entry.resource}`;

export const recorded = (policy: AstroPolicy | undefined): RecordedPolicy => {
  const sources = new Map<string, Set<string>>();
  const note = (name: string, ...more: readonly string[]): void => {
    sources.set(name, new Set([...(sources.get(name) ?? []), ...more]));
  };
  const forwarded =
    <E extends Entry>(name: string, insert: ((entry: E) => void) | undefined) =>
    (entry: E): void => {
      note(name, sourceOf(entry));
      insert?.(entry);
    };

  return {
    insertDirective: (directive) => {
      const [name = '', ...more] = directive.trim().split(/\s+/);
      note(name, ...more);
      policy?.insertDirective(directive);
    },
    insertScriptResource: forwarded('script-src', policy?.insertScriptResource.bind(policy)),
    insertStyleResource: forwarded('style-src', policy?.insertStyleResource.bind(policy)),
    insertScriptHash: forwarded('script-src', policy?.insertScriptHash.bind(policy)),
    insertStyleHash: forwarded('style-src', policy?.insertStyleHash.bind(policy)),
    get record() {
      return [...sources]
        .map(([name, of]) => [name, ...[...of].sort()].join(' '))
        .sort()
        .join('; ');
    },
  };
};
