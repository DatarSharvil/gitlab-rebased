export type Control = 'left' | 'right' | 'jump' | 'restart' | 'skip' | 'sound';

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
  n: 'skip',
  N: 'skip',
  m: 'sound',
  M: 'sound',
};

export const controlOf = (key: string): Control | undefined => CONTROLS[key];

export const ownsKeys = (target: EventTarget | null) => {
  const tagName = (target as { tagName?: unknown } | null)?.tagName;
  return typeof tagName === 'string' && /^(?:BUTTON|INPUT|A)$/.test(tagName);
};

const takesText = (target: EventTarget | null) => {
  const tagName = (target as { tagName?: unknown } | null)?.tagName;
  return typeof tagName === 'string' && /^(?:INPUT|TEXTAREA|SELECT)$/.test(tagName);
};

export const letGoOfPointer = (event: Pick<MouseEvent, 'detail' | 'currentTarget'>) => {
  if (event.detail > 0) (event.currentTarget as { blur?: () => void } | null)?.blur?.();
};

export const withModifier = (event: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey'>) =>
  event.ctrlKey || event.metaKey || event.altKey;

export const controlFor = (
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>,
): Control | undefined => {
  if (withModifier(event)) return undefined;
  if (event.key === ' ' && ownsKeys(event.target)) return undefined;
  const control = controlOf(event.key);
  return (control === 'skip' || control === 'sound') && takesText(event.target) ? undefined : control;
};

const SCROLLING = new Set(['ArrowDown', 'PageDown', 'PageUp', 'Home', 'End']);

export const scrollsThePage = (
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>,
): boolean => !withModifier(event) && SCROLLING.has(event.key) && !takesText(event.target);

export const PORTRAIT_TOUCH = '(orientation: portrait) and (pointer: coarse)';

export const COARSE = '(pointer: coarse)';

export const PHONE_SIDEWAYS = '(max-height: 520px) and (orientation: landscape)';
