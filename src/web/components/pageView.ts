import type { PublishedData } from '~/cli/published_files';
import type { YearAt } from './yearMenu';

export type Subject = PublishedData['user_info'];

export interface PageView<Compute extends (report: PublishedData) => unknown> {
  readonly data: ReturnType<Compute>;
  readonly year: string;
  readonly instanceUrl: string;
  readonly lastUpdated: string;
  readonly base: string;
  readonly years?: readonly YearAt[];
}
