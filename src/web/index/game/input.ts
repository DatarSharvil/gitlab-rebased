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

export const ownsKeys = (target: EventTarget | null) => {
  const tagName = (target as { tagName?: unknown } | null)?.tagName;
  return typeof tagName === 'string' && /^(?:BUTTON|INPUT|A)$/.test(tagName);
};

export const letGoOfPointer = (event: Pick<MouseEvent, 'detail' | 'currentTarget'>) => {
  if (event.detail > 0) (event.currentTarget as { blur?: () => void } | null)?.blur?.();
};

export const controlFor = (
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>,
): Control | undefined => {
  if (event.ctrlKey || event.metaKey || event.altKey) return undefined;
  if (event.key === ' ' && ownsKeys(event.target)) return undefined;
  return controlOf(event.key);
};

export const PORTRAIT_TOUCH = '(orientation: portrait) and (pointer: coarse)';

export const COARSE = '(pointer: coarse)';
