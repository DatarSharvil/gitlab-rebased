/** Every island's props, which is what Astro serialised into the page and so what the page published. */
export const serialisedProps = (source: string): string[] =>
  [...source.matchAll(/<astro-island\b[^>]*\bprops="([^"]*)"/g)].map(([, props]) =>
    props.replaceAll('&quot;', '"').replaceAll('&amp;', '&'),
  );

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
