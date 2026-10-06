import { z } from 'zod';
import { isYear } from './years';

export const PUBLISH_PATH = '/publish';

export type Kind = 'public report' | 'private part';

export const sentReportSchema = z
  .object({
    kind: z.literal('public report'),
    instanceUrl: z.string().min(1),
    year: z.string().refine(isYear),
    report: z.unknown(),
  })
  .strict();

/** A refusal carries field paths and never a value: a sender's output is a CI job log on a forkable project. */
export const answerSchema = z.union([
  z.object({ url: z.string().min(1) }).strict(),
  z.object({ refused: z.string().min(1) }).strict(),
]);

export type Answered = z.infer<typeof answerSchema>;
