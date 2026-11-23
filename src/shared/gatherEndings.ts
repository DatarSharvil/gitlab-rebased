import { z } from 'zod';

export const GATHERED_PATH = '/gathered';

export const FAILURE_REASONS = [
  'rate limit',
  'timed out',
  'instance failed',
  'refused',
  'unreachable',
  'other',
] as const;

export type FailureReason = (typeof FAILURE_REASONS)[number];

export const STOP_REASONS = [
  ...FAILURE_REASONS,
  'unreadable report',
  'store',
  'ran too long',
  'shut down',
  'stopped answering',
  'taken down',
  'wiped',
  'called off',
] as const;

export type StopReason = (typeof STOP_REASONS)[number];

export const toldSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('started') }).strict(),
  z.object({ state: z.literal('gathered'), seconds: z.number().nonnegative() }).strict(),
  z.object({ state: z.literal('stopped'), reason: z.enum(FAILURE_REASONS) }).strict(),
]);

export type Told = z.infer<typeof toldSchema>;
