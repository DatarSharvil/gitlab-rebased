import { describe, expect, it } from 'vitest';
import { narrowed } from './narrowing';
import { PUBLISHED_FILES, PUBLISHED_SCHEMAS, type PublishedData } from './published_data';
import { publishedCorpus } from './published_data_double';

const corpus = publishedCorpus;
const report = narrowed(corpus);

/** Every value in a report, however deep, so a private record cannot hide in a family this test forgot. */
const valuesIn = function* (value: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(value)) {
    for (const item of value) yield* valuesIn(item);
  } else if (value !== null && typeof value === 'object') {
    yield value as Record<string, unknown>;
    for (const item of Object.values(value)) yield* valuesIn(item);
  }
};

/** Both spellings of the per-record marker: the record families write `private`, the graph `isPrivate`. */
const privateRecords = (data: PublishedData): Record<string, unknown>[] =>
  [...valuesIn(data)].filter((value) => value.private === true || value.isPrivate === true);

/**
 * A bucket named for the half it carries, which is how a family says which records are in it. An
 * array, so the capability named the same way is not read as a bucket with a record in it.
 */
const privateBuckets = (data: PublishedData): [string, unknown[]][] =>
  PUBLISHED_FILES.flatMap((file) =>
    Object.entries(data[file] as Record<string, unknown>).filter(
      (entry): entry is [string, unknown[]] => /^private[A-Z]/.test(entry[0]) && Array.isArray(entry[1]),
    ),
  );

const graphIds = (data: PublishedData): Set<string> =>
  new Set(Object.values(data.network_graph).flatMap((nodes) => nodes.map(({ id }) => id)));

/** An id a node names that no node carries, which is an edge the graph draws to nothing. */
const dangling = (data: PublishedData): string[] => {
  const { epics, issues, mergeRequests } = data.network_graph;
  const ids = graphIds(data);

  return [
    ...epics.flatMap((epic) => (epic.parentId === undefined ? [] : [epic.parentId])),
    ...issues.flatMap((issue) => [
      ...(issue.epicId === undefined ? [] : [issue.epicId]),
      ...(issue.isPrivate ? [] : (issue.linkedIssueIds ?? [])),
    ]),
    ...mergeRequests.flatMap(({ issueIds }) => issueIds),
  ].filter((id) => !ids.has(id));
};

describe('a narrowed report', () => {
  it('carries no private record, in any family', () => {
    expect(privateRecords(report)).toEqual([]);
  });

  it('empties every private bucket rather than deleting it, so a reader still parses the report', () => {
    expect(privateBuckets(report)).toEqual(privateBuckets(corpus).map(([key]) => [key, []]));
  });

  it('records private work as a capability the run did not have, so no page offers to include it', () => {
    expect(report.run_capabilities).toEqual({ ...corpus.run_capabilities, privateWork: false });
  });

  it('leaves the public half of every family exactly as it was', () => {
    expect(report.issues.publicIssues).toEqual(corpus.issues.publicIssues);
    expect(report.epics.publicEpics).toEqual(corpus.epics.publicEpics);
    expect(report.authored_merge_requests.publicMergeRequests).toEqual(
      corpus.authored_merge_requests.publicMergeRequests,
    );
    expect(report.user_info).toEqual(corpus.user_info);
    expect(report.user_details).toEqual(corpus.user_details);
  });

  it('keeps every public graph node, and drops the ids of the private ones it removed', () => {
    const kept = Object.values(report.network_graph).flat();

    expect(kept.map(({ id }) => id)).toEqual(
      Object.values(corpus.network_graph)
        .flat()
        .filter(({ isPrivate }) => !isPrivate)
        .map(({ id }) => id),
    );
    expect(dangling(report)).toEqual([]);
  });

  it('changes nothing on a report that was narrowed already', () => {
    expect(narrowed(report)).toEqual(report);
  });

  // The generated report has a public node naming a private one in two of the four places one can,
  // so the repair is read off a graph written for it — parsed against the published schema, or a
  // node shaped like nothing the gather writes would prove the repair works on nothing. Every node
  // here names a private one and a public one both, because a repair that dropped the references it
  // should keep passes an absence check and leaves the graph with nothing joined to anything.
  describe('the references a narrowed graph node carries', () => {
    const graph = PUBLISHED_SCHEMAS.network_graph.parse({
      epics: [
        { isPrivate: true, id: 'withheld-epic', isDirectlyRelatedToUser: false, epicType: ['NA'] },
        { isPrivate: false, id: 'parent-epic', isDirectlyRelatedToUser: true, epicType: ['Authored'], confidential: false, title: 'A parent', webUrl: 'https://gitlab.example.com/parent' }, // prettier-ignore
        { isPrivate: false, id: 'withheld-parent', parentId: 'withheld-epic', isDirectlyRelatedToUser: true, epicType: ['Authored'], confidential: false, title: 'An orphan', webUrl: 'https://gitlab.example.com/orphan' }, // prettier-ignore
        { isPrivate: false, id: 'child-epic', parentId: 'parent-epic', isDirectlyRelatedToUser: true, epicType: ['Authored'], confidential: false, title: 'A child', webUrl: 'https://gitlab.example.com/child' }, // prettier-ignore
      ],
      issues: [
        { isPrivate: true, id: 'withheld-issue', isDirectlyRelatedToUser: false, projectGid: 'project', issueType: ['NA'] }, // prettier-ignore
        { isPrivate: false, id: 'linking-issue', epicId: 'withheld-epic', linkedIssueIds: ['withheld-issue', 'plain-issue'], isDirectlyRelatedToUser: true, projectGid: 'project', issueType: ['Authored'], confidential: false, title: 'A linking issue', webUrl: 'https://gitlab.example.com/linking', projectFullPath: 'group/project' }, // prettier-ignore
        { isPrivate: false, id: 'plain-issue', epicId: 'parent-epic', isDirectlyRelatedToUser: true, projectGid: 'project', issueType: ['Authored'], confidential: false, title: 'A plain issue', webUrl: 'https://gitlab.example.com/plain', projectFullPath: 'group/project' }, // prettier-ignore
      ],
      mergeRequests: [
        { isPrivate: false, id: 'mr', issueIds: ['withheld-issue', 'plain-issue'], isDirectlyRelatedToUser: true, projectGid: 'project', mrType: ['Authored'], projectVisibility: 'public', title: 'A merge request', webUrl: 'https://gitlab.example.com/mr', projectFullPath: 'group/project' }, // prettier-ignore
      ],
    });
    const narrowedGraph = narrowed({ ...corpus, network_graph: graph }).network_graph;
    const epic = (id: string) => narrowedGraph.epics.find((node) => node.id === id);
    const issue = (id: string) => narrowedGraph.issues.find((node) => node.id === id);

    it('are the ones whose node survived', () => {
      expect(epic('child-epic')).toMatchObject({ parentId: 'parent-epic' });
      expect(issue('plain-issue')).toMatchObject({ epicId: 'parent-epic' });
      expect(issue('linking-issue')).toMatchObject({ linkedIssueIds: ['plain-issue'] });
      expect(narrowedGraph.mergeRequests[0]).toMatchObject({ issueIds: ['plain-issue'] });
    });

    it('are not the ones whose node went, an edge to a node that has gone being an edge to nothing', () => {
      expect(epic('withheld-parent')).not.toHaveProperty('parentId');
      expect(issue('linking-issue')).not.toHaveProperty('epicId');
      expect(dangling({ ...corpus, network_graph: narrowedGraph })).toEqual([]);
    });

    it('was read off a graph naming a private node in each of the four places a node can', () => {
      expect(graph.epics.find((node) => node.id === 'withheld-parent')).toMatchObject({ parentId: 'withheld-epic' });
      expect(graph.issues.find((node) => node.id === 'linking-issue')).toMatchObject({ epicId: 'withheld-epic', linkedIssueIds: ['withheld-issue', 'plain-issue'] }); // prettier-ignore
      expect(graph.mergeRequests[0].issueIds).toContain('withheld-issue');
      // The one node with nothing optional on it, so the narrowing is asked for a field it has not got.
      expect(graph.issues.find((node) => node.id === 'plain-issue')).not.toHaveProperty('linkedIssueIds');
    });
  });

  // Every rule above is an absence check, and each passes a corpus with nothing to remove.
  it('was given a report with private work in every family it narrows', () => {
    expect(privateRecords(corpus).length).toBeGreaterThan(100);
    expect(privateBuckets(corpus).filter(([, records]) => records.length === 0)).toEqual([]);
    expect(corpus.run_capabilities.privateWork).toBe(true);
    expect(dangling(corpus)).toEqual([]);
    expect(
      Object.values(corpus.network_graph)
        .flat()
        .filter(({ isPrivate }) => isPrivate).length,
    ).toBeGreaterThan(50);
  });

  // The sweep above reads a report, so a sweep that walks into nothing reports nothing wrong.
  it.each([
    ['a record in a family bucket', { issues: { privateIssues: [{ private: true }] } }, 1],
    ['a node in a graph array', { network_graph: { epics: [{ isPrivate: true }] } }, 1],
    ['a public record beside it', { issues: { publicIssues: [{ private: false }] } }, 0],
    ['a flag that is not a marker', { run_capabilities: { privateWork: true } }, 0],
  ])('finds %s, %i times', (_case, data, expected) => {
    expect(privateRecords(data as unknown as PublishedData)).toHaveLength(expected);
  });
});
