export type LogReader = 'owner' | 'other';

export const loggableRef = (ref: string | number | null | undefined, reader: LogReader): string =>
  reader === 'owner' ? String(ref ?? 'unknown') : '<withheld>';
