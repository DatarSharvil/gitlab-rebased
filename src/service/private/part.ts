import { withoutDanglingEdges } from '~/cli/network_graph/bucketing';
import type { PublishedData } from '~/cli/published_data';

const A_PRIVATE_FIELD = /^private[A-Z]/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const same = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

/** Two runs list a graph's nodes and edges in different orders, so a record is matched by its id. */
const keyOf = (value: unknown): string =>
  isRecord(value) && typeof value.id === 'string' ? value.id : JSON.stringify(value);

const withoutPrivate = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.filter((one) => !isRecord(one) || one.isPrivate !== true).map(withoutPrivate);
  if (!isRecord(value)) return value;

  return Object.fromEntries(
    Object.entries(value).map(([key, held]) => [
      key,
      A_PRIVATE_FIELD.test(key) ? (Array.isArray(held) ? [] : false) : withoutPrivate(held),
    ]),
  );
};

export const publicPart = (run: PublishedData): PublishedData => {
  const held = withoutPrivate(run) as PublishedData;

  return { ...held, network_graph: withoutDanglingEdges(held.network_graph) };
};

const difference = (held: unknown, run: unknown): unknown => {
  if (same(held, run)) return undefined;
  if (Array.isArray(held) && Array.isArray(run)) {
    const counterparts = new Map(held.map((one) => [keyOf(one), one]));

    return run.flatMap((one) => {
      if (!counterparts.has(keyOf(one))) return [one];

      const changed = difference(counterparts.get(keyOf(one)), one);

      return changed === undefined ? [] : [{ ...(changed as object), id: keyOf(one) }];
    });
  }
  if (!isRecord(held) || !isRecord(run)) return run;

  return Object.fromEntries(Object.entries(run).map(([key, one]) => [key, difference(held[key], one)]));
};

export const privatePart = (run: PublishedData): unknown => difference(publicPart(run), run);

export const joined = (report: unknown, part: unknown): unknown => {
  if (Array.isArray(report) && Array.isArray(part)) {
    const held = new Set(report.map(keyOf));
    const changes = new Map(part.filter((one) => held.has(keyOf(one))).map((one) => [keyOf(one), one]));

    return [
      ...report.map((one) => joined(one, changes.get(keyOf(one)))),
      ...part.filter((one) => !held.has(keyOf(one))),
    ];
  }
  if (!isRecord(report) || !isRecord(part)) return part ?? report;

  return {
    ...report,
    ...Object.fromEntries(Object.entries(part).map(([key, held]) => [key, joined(report[key], held)])),
  };
};
