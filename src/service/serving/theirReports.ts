import { z } from 'zod';

const heldSchema = z.object({ years: z.array(z.string()) });

export const theirReports = async (username: string, send: typeof fetch = fetch): Promise<string[]> => {
  const answered = await send(`/reports/${encodeURIComponent(username)}`).catch(() => undefined);

  if (answered === undefined || !answered.ok) return [];

  const read = heldSchema.safeParse(await answered.json().catch(() => undefined));

  return read.success ? read.data.years : [];
};

export const theirLatestReport = async (username: string, send: typeof fetch = fetch): Promise<string | undefined> => {
  const [newest] = await theirReports(username, send);

  return newest === undefined ? undefined : `/${encodeURIComponent(username)}/${newest}`;
};
