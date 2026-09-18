import { z } from 'zod';
import { isYear } from './years';

/** Where a report arrives, named once so a sender and the route cannot disagree about it. */
export const PUBLISH_PATH = '/publish';

export const sentReportSchema = z
  .object({
    /** The instance the run read. An account number is that instance's own numbering of one. */
    instanceUrl: z.string().min(1),
    year: z.string().refine(isYear),
    report: z.unknown(),
  })
  .strict();

export type SentReport = z.infer<typeof sentReportSchema>;

/** A refusal carries field paths and never a value: a sender's output is a CI job log on a forkable project. */
export const answerSchema = z.union([
  z.object({ url: z.string().min(1) }).strict(),
  z.object({ refused: z.string().min(1) }).strict(),
]);

export type Answered = z.infer<typeof answerSchema>;
