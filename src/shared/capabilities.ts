import { z } from 'zod';

export const runCapabilitiesSchema = z
  .object({
    epics: z.boolean(),
    assignedEpics: z.boolean(),
    issueWeight: z.boolean(),
    issueBlocking: z.boolean(),
    diffStats: z.boolean(),
    privateWork: z.boolean(),
    activityEvents: z.boolean().optional(),
    achievements: z.boolean().optional(),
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
  activityEvents: true,
  achievements: true,
};

export const CAPABILITY_LABELS: Record<Capability, string> = {
  epics: 'epics',
  assignedEpics: 'epics you were assigned',
  issueWeight: 'issue weight',
  issueBlocking: 'issue blocking relationships',
  diffStats: 'diff statistics',
  privateWork: 'private work',
  activityEvents: 'comments, approvals or pushes',
  achievements: 'achievements',
};

const CAPABILITY_NAMES = Object.keys(CAPABILITY_LABELS) as Capability[];

export const INSTANCE_CAPABILITIES: readonly Capability[] = CAPABILITY_NAMES.filter(
  (name) => name !== 'privateWork' && name !== 'activityEvents',
);
