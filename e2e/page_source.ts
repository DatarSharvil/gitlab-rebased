/** What a served page published, read off the HTML rather than off the screen. */

/** Every island's props, which is what Astro serialised into the page and so what the page published. */
export const serialisedProps = (source: string): string[] =>
  [...source.matchAll(/<astro-island\b[^>]*\bprops="([^"]*)"/g)].map(([, props]) =>
    props.replaceAll('&quot;', '"').replaceAll('&amp;', '&'),
  );

/**
 * A private bucket the page published a record of. A projection selects fields, so a private record
 * arrives carrying none of the flags that named it private in the report — an entry per private
 * record and nothing to recognise it by. The bucket it is in is what says what it is.
 *
 * The network graph is the other half: it writes both buckets into one array per node type and
 * marks each node, so its private records are found by the mark rather than by the bucket.
 */
export const privateRecordsIn = (props: string): string[] => {
  const found: string[] = [];
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      // Astro serialises a value as `[type, value]`, so an array of records arrives as `[1, [...]]`.
      for (const item of value) walk(item);
    } else if (value !== null && typeof value === 'object') {
      for (const [key, [, carried]] of Object.entries(value as Record<string, [number, unknown]>)) {
        if (/^private[A-Z]/.test(key) && Array.isArray(carried) && carried.length > 0) {
          found.push(`${key}: ${carried.length}`);
        }
        if (key === 'isPrivate' && carried === true) found.push('isPrivate: 1');
      }
      for (const item of Object.values(value)) walk(item);
    }
  };

  walk(JSON.parse(props));
  return found;
};

/** Every private record in every island of one page, which is the whole of what it gave away. */
export const privateRecordsPublishedBy = (source: string): string[] =>
  serialisedProps(source).flatMap(privateRecordsIn);
