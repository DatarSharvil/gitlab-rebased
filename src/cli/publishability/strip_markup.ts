export interface StripMarkupResult<T> {
  value: T;
  // Indices collapsed, so this is bounded by the schema: a poisoned dataset cannot choose the log's size.
  fields: string[];
  count: number;
}

/** Element-content safety, not universal: attribute contexts keep the `html` tag in `src/web/components/tooltip.ts`. */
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
      // Not escaped: the graph takes five of these back off the run, so it double-applies. `<` alone: 16% of bios carry `&` or `'`.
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
