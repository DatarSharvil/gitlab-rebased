import { z } from 'zod';

export const instanceCapabilitiesSchema = z
  .object({
    epics: z.boolean(),
    issueWeight: z.boolean(),
    issueBlocking: z.boolean(),
  })
  .strict();

export type InstanceCapabilities = z.infer<typeof instanceCapabilitiesSchema>;

export type Capability = keyof InstanceCapabilities;

/** What an EE instance answers, and what any test not about editions wants. */
export const EVERY_CAPABILITY: InstanceCapabilities = { epics: true, issueWeight: true, issueBlocking: true };

export const NO_CAPABILITY: InstanceCapabilities = { epics: false, issueWeight: false, issueBlocking: false };

/**
 * Read by the CLI warning and by the page that stands in for the missing statistic, so a
 * capability is named the same way in the job log and in the published site.
 */
export const CAPABILITY_LABELS: Record<Capability, string> = {
  epics: 'epics',
  issueWeight: 'issue weight',
  issueBlocking: 'issue blocking relationships',
};

// Derived rather than listed, so a fourth capability cannot be added to the schema and left out
// of the flag that withholds it.
export const CAPABILITY_NAMES = Object.keys(CAPABILITY_LABELS) as Capability[];
