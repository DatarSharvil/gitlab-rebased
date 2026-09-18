import type { PublishedData } from './published_data';

type Graph = PublishedData['network_graph'];
type GraphNode = Graph[keyof Graph][number];

/** The filter is not a type guard, and the fields a public node carries are on its arm of the union alone. */
const isPublic = <Node extends GraphNode>(node: Node): node is Extract<Node, { isPrivate: false }> => !node.isPrivate;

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
