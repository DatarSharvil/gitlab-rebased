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

export const progressBarFillClasses = (variant: ProgressBarVariant): string =>
  ['gl-h-full gl-rounded-full gl-transition-all gl-duration-slow', FILLS[variant]].join(' ');

export const progressShare = (value: number, max: number): number =>
  Math.min(100, Math.max(0, percentageOf(value, max)));
