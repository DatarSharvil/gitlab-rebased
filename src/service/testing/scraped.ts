import type { Meters } from '../metrics/meters';

export const scraped = async (meters: Meters, series: string): Promise<number> => {
  const line = (await meters.exposition()).split('\n').find((each) => each.startsWith(`${series} `));

  return line === undefined ? 0 : Number(line.slice(series.length + 1));
};
