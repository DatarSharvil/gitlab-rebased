import { z } from 'zod';
import { isYear } from './years';

export const PUBLISH_PATH = '/publish';

export const sentReportSchema = z
  .object({
    kind: z.literal('public report'),
    instanceUrl: z.string().min(1),
    year: z.string().refine(isYear),
    report: z.unknown(),
  })
  .strict();

export const answerSchema = z.union([
  z.object({ url: z.string().min(1) }).strict(),
  z.object({ refused: z.string().min(1) }).strict(),
]);

export type Answered = z.infer<typeof answerSchema>;
