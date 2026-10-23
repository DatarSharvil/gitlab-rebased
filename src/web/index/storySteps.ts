export interface Press {
  key: string;
  modified: boolean;
  target: string;
  editable?: boolean;
}

const FORWARD = new Set(['ArrowRight', 'j', 'J']);
const BACK = new Set(['ArrowLeft', 'k', 'K']);

const within = (index: number, count: number) => Math.min(Math.max(index, 0), count - 1);

const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const PRESSABLE = new Set(['A', 'BUTTON', 'SUMMARY', ...FIELDS]);

export const stepFor = (press: Press, at: number, count: number): number | undefined => {
  if (press.modified || press.editable || FIELDS.has(press.target)) return undefined;
  if (press.key === 'Enter') return at === 0 && !PRESSABLE.has(press.target) ? within(1, count) : undefined;
  if (FORWARD.has(press.key)) return within(at + 1, count);
  if (BACK.has(press.key)) return within(at - 1, count);
  return undefined;
};

export const tickFor = (key: string, at: number, count: number): number | undefined => {
  if (key === 'ArrowRight' || key === 'ArrowDown') return within(at + 1, count);
  if (key === 'ArrowLeft' || key === 'ArrowUp') return within(at - 1, count);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return undefined;
};

export const glideDuration = (distance: number) => Math.min(Math.max(1400 + Math.abs(distance) * 0.45, 1800), 5200);

export const easeInOut = (done: number) => -(Math.cos(Math.PI * done) - 1) / 2;

const SCROLLING = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);

export const haltsGlide = (key: string) => SCROLLING.has(key);

export const announcement = (index: number, count: number, label: string, headline: string) => {
  const part = `Part ${index + 1} of ${count}: ${label}`;
  const heard = headline.replace(/\s+/g, ' ').trim();
  return heard ? `${part}. ${heard}` : part;
};
