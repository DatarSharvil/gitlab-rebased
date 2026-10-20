const A_MINUTE_MS = 60_000;

export const mostInAMinute = (sent: readonly number[]): number =>
  Math.max(...sent.map((from) => sent.filter((at) => at >= from && at < from + A_MINUTE_MS).length));
