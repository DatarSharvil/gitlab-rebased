export interface StripMarkupResult<T> {
  value: T;
  // Array indices are collapsed, so this is bounded by the schema rather than by the data — the
  // same property that keeps a poisoned dataset from choosing how much a fork's job log prints.
  fields: string[];
  count: number;
}

/**
 * Removes every `<` from every string, so an emitted value cannot open an element wherever the site
 * later assigns it to `innerHTML`. The guarantee is element-content safety, not universal safety:
 * attribute contexts keep their own mechanism, the escaping `html` tag in `src/web/components/tooltip.ts`.
 */
export const stripMarkupOpeners = <T>(data: T): StripMarkupResult<T> => {
  const fields = new Set<string>();
  let count = 0;

  const walk = (value: unknown, path: string): unknown => {
    if (typeof value === 'string') {
      if (!value.includes('<')) {
        return value;
      }
      fields.add(path);
      count++;
      // Removed rather than escaped, and `<` alone. Escaping double-applies, because the network
      // graph reads five of these files back off disk and so crosses this seam twice. Widening to
      // `[&<>"']` costs real data for no gain: `&` opens an entity, which decodes to a character and
      // cannot start a tag, and 16% of real profile bios carry an apostrophe or an ampersand.
      return value.replaceAll('<', '');
    }
    if (Array.isArray(value)) {
      return value.map((item) => walk(item, `${path}[]`));
    }
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, walk(item, path === '' ? key : `${path}.${key}`)]),
      );
    }
    return value;
  };

  return { value: walk(data, '') as T, fields: [...fields], count };
};
