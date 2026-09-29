export const spanSeconds = (createdAt: string, endedAt?: string | null): number | null => {
  if (!createdAt || !endedAt) {
    return null;
  }

  const seconds = Math.round((new Date(endedAt).getTime() - new Date(createdAt).getTime()) / 1000);

  // An unreadable timestamp gives `NaN`, which fails this comparison along with a negative span.
  return seconds >= 0 ? seconds : null;
};
