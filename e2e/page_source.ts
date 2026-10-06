export const serialisedProps = (source: string): string[] =>
  [...source.matchAll(/<astro-island\b[^>]*\bprops="([^"]*)"/g)].map(([, props]) =>
    props.replaceAll('&quot;', '"').replaceAll('&amp;', '&'),
  );

export const privateWorkOf = (source: string): boolean | undefined => {
  const said = serialisedProps(source)
    .map((props) => /"privateWork":\[0,(true|false)\]/.exec(props)?.[1])
    .find((value) => value !== undefined);

  return said === undefined ? undefined : said === 'true';
};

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
