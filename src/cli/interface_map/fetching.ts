import type { PublishedFile } from '../published_data';

/**
 * What a field costs to gather, in the only unit that survives a change of machine and of account:
 * what the run has to ask for to have it.
 *
 * Where a field arrives by more than one route — off a query for one record and off a file the run
 * already wrote for another — the class is the dearest of them, because that is the one a
 * contributor has to plan for.
 */
export const COST_CLASSES = {
  free: 'Carried by a request the run makes anyway, or computed from one that was.',
  batched: 'A request per batch of records.',
  'per record': 'A request per record.',
  'per record, paged': 'A walk of one record\u2019s connections: a request per page of them, per record.',
  'once per project': 'A request per distinct project the records touch, however many touch it.',
  'once per group': 'A request per distinct group, and one more per ancestor above it.',
} as const;

export type CostClass = keyof typeof COST_CLASSES;

/** One way a collection's fields are come by, and the fields that come by it. */
export interface Source {
  /** How it is fetched, in a phrase: the connection walked, the query issued, the call made. */
  readonly fetched: string;
  readonly cost: CostClass;
  readonly fields: readonly string[];
}

export interface Fetching {
  readonly sources: readonly Source[];
  /**
   * A field no page ever reads, against the processor that reads the published file back off disk
   * for it. The gather is a pipeline through the output directory as well as a list of files, and
   * these are the fields that exist for the later half of it.
   */
  readonly readBack?: Readonly<Record<string, string>>;
}

/** The verdict is one field's value and several requests' cost, in the same shape four times over. */
const verdict = (fields: string[], hosted: 'project' | 'group'): Source =>
  hosted === 'project'
    ? { fetched: 'The publishability verdict, off a project lookup and a group lookup', cost: 'once per project', fields } // prettier-ignore
    : {
        fetched: 'The publishability verdict, off a group lookup and one per ancestor',
        cost: 'once per group',
        fields,
      };

/**
 * The three merge request files are one processor run three times over one schema, so they are
 * fetched identically and differ only in which connection on the user is walked.
 */
const MERGE_REQUESTS: Fetching = {
  sources: [
    {
      fetched: 'The merge request connection on the user this file is named for, walked once',
      cost: 'free',
      fields: ['mrId', 'projectId', 'projectVisibility', 'createdAt', 'mergedAt', 'iid', 'projectGroupFullPath', 'title', 'webUrl', 'projectName', 'projectFullPath', 'authorUsername', 'reviewerUsernames', 'commitCount'], // prettier-ignore
    },
    {
      fetched: 'Selected on that same walk, and only where the run\u2019s token may read a diff at all',
      cost: 'free',
      fields: ['diffStats'],
    },
    {
      fetched: 'Folded from the diffs that walk carried, so an absent capability publishes zero rather than nothing', // prettier-ignore
      cost: 'free',
      fields: ['totalLinesAdded', 'totalLinesDeleted', 'fileTypeCounts'],
    },
    { fetched: 'The span between the two timestamps that walk carried', cost: 'free', fields: ['mergeDurationSeconds'] }, // prettier-ignore
    { fetched: 'Which of the three files this is, which is a constant', cost: 'free', fields: ['mrType'] },
    {
      fetched: 'A second query for labels and milestones, ten merge requests of one project at a time',
      cost: 'batched',
      fields: ['labels', 'milestone'],
    },
    { fetched: 'One request for a page of the pipelines, comments and commits of twenty-five of a project\u2019s merge requests, and a walk on for a record whose page promised more', cost: 'batched', fields: ['pipelineCount', 'pipelineDuration', 'pipelineStatusCounts', 'jobCount', 'failedJobCount'] }, // prettier-ignore
    { fetched: 'Selected on those same requests, and only for a merge request the verdict published', cost: 'batched', fields: ['commentCounts', 'commitCounts'] }, // prettier-ignore
    verdict(['private'], 'project'),
  ],
  readBack: {
    mrId: 'network_graph',
    iid: 'network_graph',
    mrType: 'network_graph',
    projectGroupFullPath: 'network_graph',
    projectVisibility: 'network_graph',
  },
};

/**
 * How every published field is come by, and what that costs.
 *
 * Declared rather than derived: no query says which field of a schema it fills, and a field folded
 * out of three others says less about its cost than a sentence does. `src/rules/interface_map.test.ts`
 * holds the declaration to the schemas in both directions, so it can be out of date about how a
 * field is fetched but never about which fields there are.
 *
 * Keyed by file and then by collection, because the graph publishes three collections in one file
 * and a field name means a different thing in each.
 */
const FETCHING: Record<PublishedFile, Record<string, Fetching>> = {
  run_capabilities: {
    run_capabilities: {
      sources: [
        {
          fetched: 'A probe for one field of the instance\u2019s schema, one document per field so a rejection names it', // prettier-ignore
          cost: 'free',
          fields: ['issueWeight', 'issueBlocking'],
        },
        {
          fetched: 'Two such probes, since an instance answering only one still takes the path that asks for neither',
          cost: 'free',
          fields: ['epics'],
        },
        {
          fetched: 'Whether the run\u2019s token is a granular one, off one REST call for the token itself',
          cost: 'free',
          fields: ['diffStats'],
        },
        { fetched: 'Those same two probes, and that same token class', cost: 'free', fields: ['assignedEpics'] },
      ],
    },
  },
  user_info: {
    user_info: {
      sources: [
        {
          fetched: 'One query for the reader\u2019s own profile, which is the whole of what this file costs',
          cost: 'free',
          fields: ['username', 'name', 'avatarUrl', 'webUrl', 'joinedAt', 'bio'],
        },
      ],
    },
  },
  epics: {
    epics: {
      sources: [
        {
          fetched: 'A details query per epic the group walks found, which is where an epic\u2019s every fact comes from', // prettier-ignore
          cost: 'per record',
          fields: ['id', 'groupId', 'createdAt', 'closedAt', 'state', 'confidential', 'ancestors', 'participantUsernames', 'title', 'webUrl', 'groupFullPath', 'authorUsername', 'labels'], // prettier-ignore
        },
        { fetched: 'Which of the two group walks found the epic', cost: 'free', fields: ['epicTypes'] },
        { fetched: 'A walk over the epic\u2019s comments', cost: 'per record, paged', fields: ['commentCount', 'commentCounts'] }, // prettier-ignore
        verdict(['private'], 'group'),
      ],
      readBack: {
        confidential: 'network_graph',
        ancestors: 'network_graph',
        participantUsernames: 'user_details',
        authorUsername: 'user_details',
      },
    },
  },
  issues: {
    issues: {
      sources: [
        {
          fetched: 'The issues connection on the user, walked once as author and once as assignee',
          cost: 'free',
          fields: ['projectId', 'createdAt', 'closedAt', 'weight', 'state', 'milestone', 'confidential', 'iid', 'epicId', 'assigneeUsernames', 'id', 'issueId', 'title', 'webUrl', 'authorUsername', 'labels'], // prettier-ignore
        },
        { fetched: 'Whether the issue has one, off a selection on that same walk', cost: 'free', fields: ['hasBlockingIssues', 'hasEpic'] }, // prettier-ignore
        { fetched: 'Which of the two walks found the issue', cost: 'free', fields: ['issueTypes'] },
        {
          fetched: 'The same project lookup the verdict makes, which the walk selects none of',
          cost: 'once per project',
          fields: ['projectName', 'projectFullPath', 'projectGroupFullPath'],
        },
        { fetched: 'One request for a page of the comments of a hundred of a project\u2019s issues, and a walk on for an issue whose page promised more', cost: 'batched', fields: ['commentCount', 'commentCounts'] }, // prettier-ignore
        verdict(['private'], 'project'),
      ],
      readBack: {
        iid: 'network_graph',
        confidential: 'network_graph',
        projectGroupFullPath: 'network_graph',
        epicId: 'network_graph',
        assigneeUsernames: 'user_details',
      },
    },
  },
  assigned_merge_requests: { mergeRequests: MERGE_REQUESTS },
  reviewed_merge_requests: { mergeRequests: MERGE_REQUESTS },
  authored_merge_requests: { mergeRequests: MERGE_REQUESTS },
  network_graph: {
    epics: {
      sources: [
        {
          fetched: 'A hierarchy query per epic the walked issues name, or the epic file the run already wrote',
          cost: 'per record',
          fields: ['id', 'title', 'webUrl', 'confidential', 'parentId'],
        },
        {
          fetched: 'Whether the epic is the reader\u2019s own work',
          cost: 'free',
          fields: ['isDirectlyRelatedToUser'],
        },
        { fetched: 'The types the epic file already published', cost: 'free', fields: ['epicType'] },
        verdict(['isPrivate'], 'group'),
      ],
    },
    issues: {
      sources: [
        {
          fetched: 'A query for a page of issue ids of one project, or the request for one issue\u2019s merge requests, or the issue file the run already wrote, or the walk over one epic\u2019s issues', // prettier-ignore
          cost: 'per record',
          fields: ['id', 'epicId', 'projectGid', 'confidential', 'title', 'webUrl', 'projectFullPath'],
        },
        {
          fetched: 'Whether the issue is the reader\u2019s own work, or a neighbour the graph reached through one',
          cost: 'free',
          fields: ['isDirectlyRelatedToUser'],
        },
        { fetched: 'The types the issue file already published', cost: 'free', fields: ['issueType'] },
        {
          fetched: 'A hundred of one project\u2019s issues at a time, or a REST call per issue for a token that connection is nulled for', // prettier-ignore
          cost: 'per record',
          fields: ['linkedIssueIds'],
        },
        verdict(['isPrivate'], 'project'),
      ],
    },
    mergeRequests: {
      sources: [
        {
          fetched: 'The merge request files the run already wrote, or one request per issue for the merge requests it names \u2014 a field GitLab resolves once per document, so no page of issues can be asked at once \u2014 and a walk on for an issue that named more than a page of them', // prettier-ignore
          cost: 'per record',
          fields: ['id', 'projectGid', 'projectVisibility', 'title', 'webUrl', 'projectFullPath'],
        },
        {
          fetched: 'The variants those files name it under, or `Unrelated` for one reached through an issue',
          cost: 'free',
          fields: ['mrType'],
        },
        {
          fetched: 'Whether the merge request is the reader\u2019s own work, or one a neighbour reached',
          cost: 'free',
          fields: ['isDirectlyRelatedToUser'],
        },
        {
          fetched: 'A REST call for the merge request\u2019s related issues, made for every one of them, plus the issues that reached it the other way', // prettier-ignore
          cost: 'per record',
          fields: ['issueIds'],
        },
        verdict(['isPrivate'], 'project'),
      ],
    },
  },
  user_details: {
    users: {
      sources: [
        {
          fetched:
            'A profile query, ten usernames at a time, over every collaborator the files above name and the reader besides',
          cost: 'batched',
          fields: ['username', 'bio', 'avatarUrl', 'createdAt', 'groupCount', 'jobTitle', 'organization'],
        },
        {
          fetched: 'The stars on that same query, walked on for anyone who starred past a page, and kept only where the reader starred the same project \u2014 each of those classified before it is published and dropped if it fails, over projects looked up ten ids to a request and one REST call apiece', // prettier-ignore
          cost: 'once per project',
          fields: ['starredProjects'],
        },
      ],
    },
  },
};

/** How a collection is fetched, or nothing where the declaration has never heard of it. */
export const fetchingOf = (file: PublishedFile, collection: string): Fetching | undefined =>
  FETCHING[file]?.[collection];

/** What fetches one field, or nothing where the declaration is short of it. */
export const sourceOf = (file: PublishedFile, collection: string, field: string): Source | undefined =>
  fetchingOf(file, collection)?.sources.find((source) => source.fields.includes(field));

/** Every collection the declaration covers, and every field it claims each one has. */
export const declared = (): { file: PublishedFile; collection: string; fields: string[] }[] =>
  Object.entries(FETCHING).flatMap(([file, collections]) =>
    Object.entries(collections).map(([collection, { sources, readBack }]) => ({
      file: file as PublishedFile,
      collection,
      fields: [...sources.flatMap(({ fields }) => fields), ...Object.keys(readBack ?? {})],
    })),
  );
