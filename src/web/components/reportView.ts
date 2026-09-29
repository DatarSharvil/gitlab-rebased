import type { PublishedData } from '~/cli/published_data';

export type Subject = PublishedData['user_info'];

export interface ReportView {
  readonly report: PublishedData;
  readonly year: string;
  readonly instanceUrl: string;
  readonly lastUpdated: string;
  readonly base: string;
}
