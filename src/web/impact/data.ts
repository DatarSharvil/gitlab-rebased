import type { IconName } from '../components/rebased/icon';

export const icons = {
  epic: 'epic-closed',
  issue: 'issue-closed',
  mr: 'merge-request-close',
} as const satisfies Record<string, IconName>;
