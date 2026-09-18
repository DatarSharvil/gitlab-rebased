import { z } from 'zod';

/** What the endpoint beside the routes answers with, read back rather than trusted like any fetch. */
const heldSchema = z.object({ years: z.array(z.string()) });

export const theirReports = async (username: string, send: typeof fetch = fetch): Promise<string[]> => {
  const answered = await send(`/reports/${encodeURIComponent(username)}`).catch(() => undefined);

  if (answered === undefined || !answered.ok) return [];

  const read = heldSchema.safeParse(await answered.json().catch(() => undefined));

  return read.success ? read.data.years : [];
};

/** The address of the newest of them, or nothing where the service holds none of theirs. */
export const theirLatestReport = async (username: string, send: typeof fetch = fetch): Promise<string | undefined> => {
  const [newest] = await theirReports(username, send);

  return newest === undefined ? undefined : `/${encodeURIComponent(username)}/${newest}`;
};
