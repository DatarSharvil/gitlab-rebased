import type { PublishedData } from '~/cli/published_data';

type Graph = PublishedData['network_graph'];

type MergeRequestFile = 'assigned_merge_requests' | 'reviewed_merge_requests' | 'authored_merge_requests';

type Emptied<Held, Bucket extends keyof Held> = Omit<Held, Bucket> & { readonly [Name in Bucket]: [] };

export type PublicReport = Omit<
  PublishedData,
  'run_capabilities' | 'epics' | 'issues' | MergeRequestFile | 'network_graph'
> & {
  readonly run_capabilities: Omit<PublishedData['run_capabilities'], 'privateWork'> & { readonly privateWork: false };
  readonly epics: Emptied<PublishedData['epics'], 'privateEpics'>;
  readonly issues: Emptied<PublishedData['issues'], 'privateIssues'>;
  readonly network_graph: { readonly [Family in keyof Graph]: Extract<Graph[Family][number], { isPrivate: false }>[] };
} & { readonly [File in MergeRequestFile]: Emptied<PublishedData[File], 'privateMergeRequests'> };

const A_PRIVATE_FIELD = /^private[A-Z]/;

const carried = (held: unknown): boolean => held === true || (Array.isArray(held) && held.length > 0);

const privateIn = (value: unknown, at: string): string[] => {
  if (Array.isArray(value)) {
    return [...new Set(value.flatMap((one) => (one?.isPrivate === true ? [at] : privateIn(one, at))))];
  }
  if (value === null || typeof value !== 'object') return [];

  return Object.entries(value).flatMap(([key, held]) => {
    const path = at === '' ? key : `${at}.${key}`;

    return A_PRIVATE_FIELD.test(key) ? (carried(held) ? [path] : []) : privateIn(held, path);
  });
};

export const privateWorkIn = (held: unknown): string[] => privateIn(held, '');

export const isPublic = (report: PublishedData): report is PublishedData & PublicReport =>
  privateWorkIn(report).length === 0;

export const publicReport = (report: PublishedData, what: string): PublicReport => {
  if (isPublic(report)) return report;

  throw new Error(
    `The service holds public work only, and ${what} carries private work, in ${privateWorkIn(report).join(', ')}`,
  );
};
