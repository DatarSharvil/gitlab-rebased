export const loggableRef = (ref: string | number | null | undefined): string => {
  // Guarded, unlike `logger.safe`: this one is in the gather core, which has no `process` to assume.
  if (typeof process !== 'undefined' && process.env.CI) {
    return '<withheld>';
  }
  return String(ref ?? 'unknown');
};
