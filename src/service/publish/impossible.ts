import { MERGE_REQUEST_VARIANTS } from '~/cli/merge_request/merge_request_variants';
import type { PublishedData } from '~/cli/published_data';
import { withinTheYear } from '~/shared/years';
import { itemised, population } from '~/web/projections/population';
import { anAddress, type Viewing } from '../serving/viewing';

export type Impossibility = 'impossible year' | 'outside its year' | 'another address';

const yearOf = (instant: string | number): number => new Date(instant).getUTCFullYear();

/** The instant a gather chose each record by: merge requests by merge, issues and epics by creation. */
const datedBy = (report: PublishedData): (string | null | undefined)[] => [
  ...population(report.issues).map(({ createdAt }) => createdAt),
  ...population(report.epics).map(({ createdAt }) => createdAt),
  ...MERGE_REQUEST_VARIANTS.flatMap(({ file }) => population(report[file]).map(({ mergedAt }) => mergedAt)),
];

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const NOTHING = '(?!)';

const A_NUMBER = '[1-9]\\d*';

/** GitLab's `PathRegex`: a route is segments of letters, digits, `_`, `-` and `.`. */
const A_ROUTE = '[\\w.-]+(?:/[\\w.-]+)*';

const theRoute = (path: string): string => (new RegExp(`^${A_ROUTE}$`).test(path) ? escaped(path) : NOTHING);

const theNumber = (iid: string): string => (new RegExp(`^${A_NUMBER}$`).test(iid) ? iid : NOTHING);

// `Gitlab::UrlBuilder`: an issue or an epic the instance serves as a work item is linked as one.
const AN_ISSUE = '-/(?:issues|work_items)';
const AN_EPIC = '-/(?:epics|work_items)';
const A_MERGE_REQUEST = '-/merge_requests';

interface Addressed {
  readonly webUrl: string;
  readonly after: string;
}

const addressedIn = (report: PublishedData): Addressed[] => [
  ...itemised(report.issues).map(({ webUrl, projectFullPath, iid }) => ({
    webUrl,
    after: `${theRoute(projectFullPath)}/${AN_ISSUE}/${theNumber(iid)}`,
  })),
  ...MERGE_REQUEST_VARIANTS.flatMap(({ file }) =>
    itemised(report[file]).map(({ webUrl, projectFullPath, iid }) => ({
      webUrl,
      after: `${theRoute(projectFullPath)}/${A_MERGE_REQUEST}/${theNumber(iid)}`,
    })),
  ),
  ...itemised(report.epics).map(({ webUrl, groupFullPath }) => ({
    webUrl,
    after: `groups/${theRoute(groupFullPath)}/${AN_EPIC}/${A_NUMBER}`,
  })),
  ...report.network_graph.issues.flatMap((node) =>
    node.isPrivate ? [] : [{ webUrl: node.webUrl, after: `${theRoute(node.projectFullPath)}/${AN_ISSUE}/${A_NUMBER}` }],
  ),
  ...report.network_graph.mergeRequests.flatMap((node) =>
    node.isPrivate
      ? []
      : [{ webUrl: node.webUrl, after: `${theRoute(node.projectFullPath)}/${A_MERGE_REQUEST}/${A_NUMBER}` }],
  ),
  ...report.network_graph.epics.flatMap((node) =>
    node.isPrivate ? [] : [{ webUrl: node.webUrl, after: `groups/${A_ROUTE}/${AN_EPIC}/${A_NUMBER}` }],
  ),
];

/** Matched, and read back unchanged: a browser resolves a `..` segment the pattern would let through. */
const atItsAddress =
  (instance: string) =>
  ({ webUrl, after }: Addressed): boolean =>
    new RegExp(`^${escaped(instance)}/${after}$`).test(webUrl) && new URL(webUrl).href === webUrl;

export const whyImpossible = (
  report: PublishedData,
  year: number,
  sender: Viewing,
  now: number,
): Impossibility | undefined => {
  if (!(year <= yearOf(now) && year >= yearOf(sender.viewer.joinedAt))) return 'impossible year';
  if (datedBy(report).some((instant) => !withinTheYear(instant ?? '', year))) return 'outside its year';

  const instance = anAddress(sender.instanceUrl);

  if (instance === undefined || !addressedIn(report).every(atItsAddress(instance))) return 'another address';
  return undefined;
};
