import { z } from 'zod';

/** Where a report arrives, named once so a sender and the route cannot disagree about it. */
export const PUBLISH_PATH = '/publish';

/** No published file carries the year, and every island filters its records by the one it is handed. */
const A_YEAR = /^\d{4}$/;

/**
 * What a sender puts on the wire: the report, and the two things no file in it says. The report is
 * read here as one value and checked nowhere — the schemas the site is built from are what say
 * whether it is a report, and they are asserted on arrival.
 */
export const sentReportSchema = z
  .object({
    /** The instance the run read. An account number is that instance's own numbering of one. */
    instanceUrl: z.string().min(1),
    year: z.string().regex(A_YEAR),
    report: z.unknown(),
  })
  .strict();

export type SentReport = z.infer<typeof sentReportSchema>;

/**
 * What the service answers a sender with: where the report is served, or why it is not. A refusal
 * carries field paths and never a value out of what arrived — a sender's output is a CI job log on
 * a project designed to be forked into a public one.
 */
export const answerSchema = z.union([
  z.object({ url: z.string().min(1) }).strict(),
  z.object({ refused: z.string().min(1) }).strict(),
]);

export type Answered = z.infer<typeof answerSchema>;
