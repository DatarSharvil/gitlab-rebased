import { z } from 'zod';

export const runCapabilitiesSchema = z
  .object({
    epics: z.boolean(),
    assignedEpics: z.boolean(),
    issueWeight: z.boolean(),
    issueBlocking: z.boolean(),
    diffStats: z.boolean(),
    privateWork: z.boolean(),
  })
  .strict();

export type RunCapabilities = z.infer<typeof runCapabilitiesSchema>;

export type Capability = keyof RunCapabilities;

export const EVERY_CAPABILITY: RunCapabilities = {
  epics: true,
  assignedEpics: true,
  issueWeight: true,
  issueBlocking: true,
  diffStats: true,
  privateWork: true,
};

export const NO_CAPABILITY: RunCapabilities = {
  epics: false,
  assignedEpics: false,
  issueWeight: false,
  issueBlocking: false,
  diffStats: false,
  privateWork: false,
};

/** Read by the CLI warning and by the page standing in for the statistic, so both name a capability alike. */
export const CAPABILITY_LABELS: Record<Capability, string> = {
  epics: 'epics',
  assignedEpics: 'epics you were assigned',
  issueWeight: 'issue weight',
  issueBlocking: 'issue blocking relationships',
  diffStats: 'diff statistics',
  privateWork: 'private work',
};

// Derived, not listed: a capability added to the schema cannot be left out of the flag that withholds it.
export const CAPABILITY_NAMES = Object.keys(CAPABILITY_LABELS) as Capability[];
