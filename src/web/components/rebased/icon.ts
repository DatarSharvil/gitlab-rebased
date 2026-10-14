import sprite from '@gitlab/svgs/dist/icons.svg?url';

export const ICONS = [
  'bulb',
  'chart',
  'check',
  'chevron-down',
  'chevron-left',
  'chevron-right',
  'clock',
  'close',
  'code',
  'comment',
  'epic-closed',
  'external-link',
  'filter',
  'hamburger',
  'home',
  'information-o',
  'issue-closed',
  'leave',
  'linkedin',
  'merge-request-close',
  'moon',
  'spinner',
  'sun',
  'tanuki',
  'user',
  'users',
  'volume-up',
] as const;

export type IconName = (typeof ICONS)[number];

export type IconSize = 12 | 14 | 16 | 24;

export const iconHref = (name: IconName): string => `${sprite}#${name}`;
