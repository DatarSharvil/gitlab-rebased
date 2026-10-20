import type { GatheredRecords } from './gathered';

export interface Declared {
  readonly takes: readonly (keyof GatheredRecords)[];
  readonly gathers: keyof GatheredRecords;
}

export const inRunOrder = <Processor extends Declared>(
  processors: readonly Processor[],
  held: ReadonlySet<string> = new Set(),
): Processor[] => {
  const waiting = new Map<string, Processor[]>();

  for (const processor of processors) {
    const under = waiting.get(processor.gathers) ?? [];

    under.push(processor);
    waiting.set(processor.gathers, under);
  }

  const ordered: Processor[] = [];
  const placed = new Set<Processor>();
  const gathered = new Set(held);

  const place = (processor: Processor, blocked: readonly Processor[]): void => {
    if (placed.has(processor)) return;
    if (blocked.includes(processor)) {
      throw new Error(`${[...blocked, processor].map(({ gathers }) => gathers).join(' takes ')}, which is a cycle`);
    }

    for (const name of processor.takes) {
      if (gathered.has(name)) continue;
      const producers = waiting.get(name);

      if (producers === undefined) {
        throw new Error(`${processor.gathers} takes ${name}, which no processor in this run gathers`);
      }
      for (const producer of producers) place(producer, [...blocked, processor]);
    }

    placed.add(processor);
    gathered.add(processor.gathers);
    ordered.push(processor);
  };

  for (const processor of processors) if (!held.has(processor.gathers)) place(processor, []);

  return ordered;
};
