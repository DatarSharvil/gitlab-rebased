import { z } from 'zod';
import { FIRST_YEAR } from './firstYear';

const heldSchema = z.object({
  years: z.array(z.object({ year: z.string(), at: z.string().regex(/^\/[^/]/), gatheredAt: z.iso.datetime() })),
});

const refusalSchema = z.object({ refused: z.string() });

export type YearHeld = z.infer<typeof heldSchema>['years'][number];

export const yourYears = async (send: typeof fetch = fetch): Promise<YearHeld[]> => {
  const answered = await send('/years').catch(() => undefined);

  if (answered === undefined || !answered.ok) return [];

  const read = heldSchema.safeParse(await answered.json().catch(() => undefined));

  return read.success ? read.data.years : [];
};

export const yearsToGather = (joinedAt: string, now: number): number[] => {
  const thisYear = new Date(now).getUTCFullYear();
  const joined = new Date(joinedAt).getUTCFullYear();
  const first = Number.isNaN(joined) ? thisYear : Math.min(Math.max(joined, FIRST_YEAR), thisYear);

  return Array.from({ length: thisYear - first + 1 }, (_, back) => thisYear - back);
};

export const takeDownYourYear = async (year: string, send: typeof fetch = fetch): Promise<void> => {
  const answered = await send('/years', {
    method: 'DELETE',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ year: Number(year) }),
  });

  if (answered.ok) return;

  const read = refusalSchema.safeParse(await answered.json().catch(() => undefined));

  throw new Error(read.success ? read.data.refused : `The service answered ${answered.status}`);
};

export const clockAt = (until: string, timeZone?: string): string =>
  new Date(until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });

export const waitingOnGitLab = (until: string, timeZone?: string): string =>
  `Waiting for GitLab's rate limit until ${clockAt(until, timeZone)}`;
