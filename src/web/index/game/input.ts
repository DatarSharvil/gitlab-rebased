export type Control = 'left' | 'right' | 'jump' | 'restart';

const CONTROLS: Readonly<Record<string, Control>> = {
  ArrowLeft: 'left',
  a: 'left',
  A: 'left',
  ArrowRight: 'right',
  d: 'right',
  D: 'right',
  ArrowUp: 'jump',
  ' ': 'jump',
  w: 'jump',
  W: 'jump',
  r: 'restart',
  R: 'restart',
};

export const controlOf = (key: string): Control | undefined => CONTROLS[key];

export const PORTRAIT_TOUCH = '(orientation: portrait) and (pointer: coarse)';

export const COARSE = '(pointer: coarse)';
