import type { GatheredRecords } from './gathered';

/** The whole of what ordering a run needs to know about a processor. */
export interface Declared {
  readonly takes: readonly (keyof GatheredRecords)[];
  readonly gathers: { readonly set: keyof GatheredRecords };
}

/** Every processor after the ones whose output it takes, ties going to the order it was given in. */
export const inRunOrder = <Processor extends Declared>(processors: readonly Processor[]): Processor[] => {
  const waiting = new Map<string, Processor[]>();

  for (const processor of processors) {
    const under = waiting.get(processor.gathers.set) ?? [];

    under.push(processor);
    waiting.set(processor.gathers.set, under);
  }

  const ordered: Processor[] = [];
  const placed = new Set<Processor>();
  const gathered = new Set<string>();

  const place = (processor: Processor, blocked: readonly Processor[]): void => {
    if (placed.has(processor)) return;
    if (blocked.includes(processor)) {
      throw new Error(`${[...blocked, processor].map(({ gathers }) => gathers.set).join(' takes ')}, which is a cycle`);
    }

    for (const name of processor.takes) {
      if (gathered.has(name)) continue;
      const producers = waiting.get(name);

      if (producers === undefined) {
        throw new Error(`${processor.gathers.set} takes ${name}, which no processor in this run gathers`);
      }
      for (const producer of producers) place(producer, [...blocked, processor]);
    }

    placed.add(processor);
    gathered.add(processor.gathers.set);
    ordered.push(processor);
  };

  for (const processor of processors) place(processor, []);

  return ordered;
};
