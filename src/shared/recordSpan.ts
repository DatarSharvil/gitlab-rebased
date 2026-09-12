/**
 * How long a record was open, in whole seconds, or `null` where there is no span to state: a merge
 * request from its opening to its merge, an issue or an epic to its close.
 *
 * Two records have none. One still in flight has not finished the span it is in. One GitLab
 * records as ending before it began is bad data, and its span is neither the negative number the
 * subtraction gives nor the positive distance from it. Both are withheld rather than counted,
 * which is what this project does with a figure it cannot state. Zero is a span and stays one: a
 * merge request merged in the instant it opened really did take no time.
 *
 * Stated in the half of the tree both sides import because a merge request's span is measured
 * twice — the CLI writes `mergeDurationSeconds` into the published record, and the browser
 * recomputes it off the two timestamps beside it — and those two have to agree.
 */
export const spanSeconds = (createdAt: string, endedAt?: string | null): number | null => {
  if (!createdAt || !endedAt) {
    return null;
  }

  const seconds = Math.round((new Date(endedAt).getTime() - new Date(createdAt).getTime()) / 1000);

  // An unreadable timestamp gives `NaN`, which fails this comparison along with a negative span.
  return seconds >= 0 ? seconds : null;
};
