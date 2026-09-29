import type { z } from 'zod';
import type { groupsSchema } from '../groups/group_etl';
import type { PublishedData } from '../published_data';

export type GatheredRecords = PublishedData & { groups: z.infer<typeof groupsSchema> };

export class Gathered {
  readonly #records = new Map<string, unknown>();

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
