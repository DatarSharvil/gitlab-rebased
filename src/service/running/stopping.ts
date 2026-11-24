export const STOP_REASONS = [
  'rate limit',
  'timed out',
  'instance failed',
  'refused',
  'unreachable',
  'other',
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
