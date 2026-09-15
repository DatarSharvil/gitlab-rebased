/** Shared because an MR's span is measured twice: the CLI writes it, the browser recomputes it, and both must agree. */
export const spanSeconds = (createdAt: string, endedAt?: string | null): number | null => {
  if (!createdAt || !endedAt) {
    return null;
  }

  const seconds = Math.round((new Date(endedAt).getTime() - new Date(createdAt).getTime()) / 1000);

  // An unreadable timestamp gives `NaN`, which fails this comparison along with a negative span.
  return seconds >= 0 ? seconds : null;
};
