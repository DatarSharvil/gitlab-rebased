import type { z } from 'zod';
import type { groupsSchema } from './groups/group_etl';
import type { PublishedData } from './published_data';

/** `groups` is in no published file: the epics processor is the only thing that reads it. */
export type GatheredRecords = PublishedData & { groups: z.infer<typeof groupsSchema> };

export class Gathered {
  readonly #records = new Map<string, unknown>();

  /** Untyped on the way in: the schema a processor validated against is the one that types the read. */
  add(name: string, records: unknown): void {
    this.#records.set(name, records);
  }

  /**
   * The value itself, which a reader must therefore leave alone: a sink already holds it, and one
   * keeping the object rather than serialising it would disagree with one that serialised. Throws
   * rather than answer with nothing, because a processor reading ahead of its source is misordered.
   */
  take<Name extends keyof GatheredRecords>(name: Name): GatheredRecords[Name] {
    if (!this.#records.has(name)) {
      throw new Error(`The run has not gathered ${name} yet`);
    }

    return this.#records.get(name) as GatheredRecords[Name];
  }
}
