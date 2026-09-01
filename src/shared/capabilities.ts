import { z } from 'zod';

export const runCapabilitiesSchema = z
  .object({
    epics: z.boolean(),
    assignedEpics: z.boolean(),
    issueWeight: z.boolean(),
    issueBlocking: z.boolean(),
    diffStats: z.boolean(),
  })
  .strict();

export type RunCapabilities = z.infer<typeof runCapabilitiesSchema>;

export type Capability = keyof RunCapabilities;

/** Everything a run can get, and what any test not about capabilities wants. */
export const EVERY_CAPABILITY: RunCapabilities = {
  epics: true,
  assignedEpics: true,
  issueWeight: true,
  issueBlocking: true,
  diffStats: true,
};

export const NO_CAPABILITY: RunCapabilities = {
  epics: false,
  assignedEpics: false,
  issueWeight: false,
  issueBlocking: false,
  diffStats: false,
};

/**
 * Read by the CLI warning and by the page that stands in for the missing statistic, so a
 * capability is named the same way in the job log and in the published site.
 */
export const CAPABILITY_LABELS: Record<Capability, string> = {
  epics: 'epics',
  assignedEpics: 'epics you were assigned',
  issueWeight: 'issue weight',
  issueBlocking: 'issue blocking relationships',
  diffStats: 'diff statistics',
};

// Derived rather than listed, so a new capability cannot be added to the schema and left out of
// the flag that withholds it.
export const CAPABILITY_NAMES = Object.keys(CAPABILITY_LABELS) as Capability[];
