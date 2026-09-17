import type { PublishedData } from './published_data';

// A fork owner is the subject of the report their pipeline publishes, and chose to publish its
// private bucket redacted. A visitor handed someone else's report was given no such choice, so the
// records go before the report reaches a page rather than after: an island's props are serialised
// into the HTML, and a projection is designed to reach both buckets — the activity projection hands
// the private bucket's timestamps across one entry per record. Nothing downstream of here can
// withhold what this leaves in.

type Graph = PublishedData['network_graph'];
type GraphNode = Graph[keyof Graph][number];

/** The filter is not a type guard, and the fields a public node carries are on its arm of the union alone. */
const isPublic = <Node extends GraphNode>(node: Node): node is Extract<Node, { isPrivate: false }> => !node.isPrivate;

/**
 * The graph writes both buckets into one array per node type, marked per node, so narrowing it is a
 * filter rather than a field delete — and then a repair: `computeGraphData` draws an edge per id a
 * node names, and an id whose node has gone is an edge to nothing.
 */
const publicGraph = (graph: Graph): Graph => {
  const epics = graph.epics.filter(isPublic);
  const issues = graph.issues.filter(isPublic);
  const epicIds = new Set(epics.map(({ id }) => id));
  const issueIds = new Set(issues.map(({ id }) => id));

  return {
    epics: epics.map(({ parentId, ...epic }) => (parentId !== undefined && epicIds.has(parentId) ? { ...epic, parentId } : epic)), // prettier-ignore
    issues: issues.map(({ epicId, linkedIssueIds, ...issue }) => ({
      ...issue,
      ...(epicId !== undefined && epicIds.has(epicId) ? { epicId } : {}),
      ...(linkedIssueIds === undefined ? {} : { linkedIssueIds: linkedIssueIds.filter((id) => issueIds.has(id)) }),
    })),
    mergeRequests: graph.mergeRequests
      .filter(isPublic)
      .map((mergeRequest) => ({ ...mergeRequest, issueIds: mergeRequest.issueIds.filter((id) => issueIds.has(id)) })),
  };
};

/**
 * One line per published file, so what is left in reads against the schema list in
 * `published_data.ts`. A bucket is emptied rather than deleted: the schema the site is built from
 * is the one the CLI wrote. The run capability goes with the records, because every
 * include-private control stands down to the notice when it is absent.
 */
export const narrowed = (report: PublishedData): PublishedData => ({
  run_capabilities: { ...report.run_capabilities, privateWork: false },
  user_info: report.user_info,
  user_details: report.user_details,
  epics: { ...report.epics, privateEpics: [] },
  issues: { ...report.issues, privateIssues: [] },
  assigned_merge_requests: { ...report.assigned_merge_requests, privateMergeRequests: [] },
  reviewed_merge_requests: { ...report.reviewed_merge_requests, privateMergeRequests: [] },
  authored_merge_requests: { ...report.authored_merge_requests, privateMergeRequests: [] },
  network_graph: publicGraph(report.network_graph),
});
