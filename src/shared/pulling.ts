import { z } from 'zod';

export const REPORT_FILE = 'report.json';

export const pulledSchema = z
  .object({
    instanceUrl: z.string().min(1),
    gatheredAt: z.string().min(1),
    report: z.unknown(),
  })
  .strict();
