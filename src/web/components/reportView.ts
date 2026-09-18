import type { PublishedData } from '~/cli/published_data';

/** The person a report is about, which is who the chrome around every page of it names. */
export type Subject = PublishedData['user_info'];

export interface ReportView {
  readonly report: PublishedData;
  /** The year it is of. Every island filters its records by the one it is handed. */
  readonly year: string;
  /** The instance it was gathered from, which every link to a record follows. */
  readonly instanceUrl: string;
  /** When the run that wrote it read that instance. */
  readonly lastUpdated: string;
  /** The site this page is part of, which every link on it is under. */
  readonly base: string;
}
