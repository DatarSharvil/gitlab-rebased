import type { z } from 'zod';
import { runCapabilitiesSchema } from '~/shared/capabilities';
import { contributionsSchema } from '../contributions/contribution_bucketing';
import { epicsSchema } from '../epics/epics_bucketing';
import { groupsSchema } from '../groups/group_schema';
import { issuesSchema } from '../issues/issue_bucketing';
import { mergeRequestsSchema } from '../merge_request/merge_request_bucketing';
import { userDetailsOutputSchema } from '../user_info/user_details_bucketing';
import { userInfoSchema } from '../user_info/user_schema';

export const RECORD_SETS = {
  probed_capabilities: runCapabilitiesSchema,
  run_capabilities: runCapabilitiesSchema,
  user_info: userInfoSchema,
  epics: epicsSchema,
  issues: issuesSchema,
  assigned_merge_requests: mergeRequestsSchema,
  reviewed_merge_requests: mergeRequestsSchema,
  authored_merge_requests: mergeRequestsSchema,
  contributions: contributionsSchema,
  user_details: userDetailsOutputSchema,
  groups: groupsSchema,
} satisfies Record<string, z.ZodType>;

export type GatheredRecords = { [Set in keyof typeof RECORD_SETS]: z.infer<(typeof RECORD_SETS)[Set]> };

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
