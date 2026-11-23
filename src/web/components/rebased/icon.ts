import sprite from '@gitlab/svgs/dist/icons.svg?url';

export const ICONS = [
  'chevron-down',
  'chevron-right',
  'clock',
  'close',
  'comment',
  'dashboard',
  'external-link',
  'filter',
  'heart',
  'home',
  'leave',
  'moon',
  'remove',
  'spinner',
  'sun',
  'tanuki',
  'user',
] as const;

export type IconName = (typeof ICONS)[number];

export type IconSize = 12 | 14 | 16 | 24;

export const iconHref = (name: IconName): string => `${sprite}#${name}`;
