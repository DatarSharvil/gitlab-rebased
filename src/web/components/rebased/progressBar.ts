import { percentageOf } from '../../figures/percentage';

export type ProgressBarVariant = 'success' | 'danger' | 'warning' | 'info' | 'neutral' | 'brand';

const FILLS = {
  success: 'bg-(--gl-status-success-icon-color)',
  danger: 'bg-(--gl-status-danger-icon-color)',
  warning: 'bg-(--gl-status-warning-icon-color)',
  info: 'bg-(--gl-status-info-icon-color)',
  neutral: 'bg-(--gl-status-neutral-icon-color)',
  brand: 'bg-(--gl-status-brand-icon-color)',
} as const;

export const PROGRESS_BAR_TRACK = 'gl-h-3 gl-rounded-full gl-bg-strong gl-overflow-hidden';

/** A list of label, bar and count rows: one grid, so each column is as wide as its widest row. */
export const PROGRESS_ROWS = 'gl-grid gl-items-center gl-gap-x-3';

export const PROGRESS_ROWS_STYLE = { gridTemplateColumns: 'minmax(0, 1fr) auto auto' } as const;

export const PROGRESS_ROW = 'gl-contents';

export const PROGRESS_ROW_LABEL = 'gl-min-w-0 gl-truncate gl-text-base gl-leading-20 gl-text-default';

export const PROGRESS_ROW_BAR = 'gl-w-15';

export const PROGRESS_ROW_COUNT = 'gl-flex gl-justify-end gl-text-base gl-leading-20 gl-font-semibold gl-text-default';

export const progressBarFillClasses = (variant: ProgressBarVariant): string =>
  ['gl-h-full gl-rounded-full gl-transition-all gl-duration-slow', FILLS[variant]].join(' ');

export const progressShare = (value: number, max: number): number =>
  Math.min(100, Math.max(0, percentageOf(value, max)));
