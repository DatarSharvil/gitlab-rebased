import sprite from '@gitlab/svgs/dist/icons.svg?url';

export const ICONS = [
  'chart',
  'chevron-down',
  'chevron-left',
  'chevron-right',
  'clock',
  'close',
  'code',
  'comment',
  'external-link',
  'filter',
  'hamburger',
  'home',
  'information-o',
  'leave',
  'linkedin',
  'moon',
  'remove',
  'spinner',
  'sun',
  'tanuki',
  'user',
  'users',
] as const;

export type IconName = (typeof ICONS)[number];

export type IconSize = 12 | 14 | 16 | 24;

export const iconHref = (name: IconName): string => `${sprite}#${name}`;
