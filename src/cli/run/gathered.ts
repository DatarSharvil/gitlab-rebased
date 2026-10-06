import type { z } from 'zod';
import type { groupsSchema } from '../groups/group_etl';
import type { PublishedData } from '../published_data';

export type GatheredRecords = PublishedData & { groups: z.infer<typeof groupsSchema> };

export interface Resuming {
  readonly held: ReadonlyMap<string, unknown>;
  finished(name: keyof GatheredRecords, records: unknown): Promise<void>;
}

export class Gathered {
  readonly #records: Map<string, unknown>;

  constructor(held: ReadonlyMap<string, unknown> = new Map()) {
    this.#records = new Map(held);
  }

  add(name: keyof GatheredRecords, records: unknown): void {
    this.#records.set(name, records);
  }

  take<Name extends keyof GatheredRecords>(name: Name): GatheredRecords[Name] {
    if (!this.#records.has(name)) {
      throw new Error(`The run has not gathered ${name} yet`);
    }

    return this.#records.get(name) as GatheredRecords[Name];
  }
}
