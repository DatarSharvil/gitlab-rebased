import { z } from 'zod';

export const REPORT_FILE = 'report.json';

export const pulledSchema = z
  .object({
    instanceUrl: z.string().regex(/^https?:\/\/[^\s\p{Cc}]+$/u),
    gatheredAt: z.iso.datetime(),
    report: z.unknown(),
  })
  .strict();
