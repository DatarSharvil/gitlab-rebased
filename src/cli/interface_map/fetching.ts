import type { PublishedFile } from '../published_data';

export const COST_CLASSES = {
  free: 'Carried by a request the run makes anyway, or computed from one that was.',
  batched: 'A request per batch of records.',
  'per record': 'A request per record.',
  'per record, paged': 'A walk of one record\u2019s connections: a request per page of them, per record.',
  'once per project': 'A request per distinct project the records touch, however many touch it.',
  'once per group': 'A request per distinct group, and one more per ancestor above it.',
} as const;

export type CostClass = keyof typeof COST_CLASSES;

export interface Source {
  readonly fetched: string;
  readonly cost: CostClass;
  readonly fields: readonly string[];
}

export const PUBLISH_CHECK = 'the publish check';

export interface Fetching {
  readonly sources: readonly Source[];
  readonly readBack?: Readonly<Record<string, string>>;
}

const verdict = (fields: string[], hosted: 'project' | 'group'): Source =>
  hosted === 'project'
    ? { fetched: 'The publishability verdict, off a project lookup and a group lookup', cost: 'once per project', fields } // biome-ignore format: the fetch table reads a row at a time
    : {
        fetched: 'The publishability verdict, off a group lookup and one per ancestor',
        cost: 'once per group',
        fields,
      };

const MERGE_REQUESTS: Fetching = {
  sources: [
    {
      fetched: 'The merge request connection on the user this file is named for, walked a month at a time',
      cost: 'free',
      fields: ['projectId', 'projectVisibility', 'createdAt', 'mergedAt', 'iid', 'title', 'webUrl', 'projectName', 'projectFullPath', 'authorUsername', 'reviewerUsernames', 'commitCount'], // biome-ignore format: the fetch table reads a row at a time
    },
    {
      fetched: 'Selected on that same walk, and only where the run\u2019s token may read a diff at all',
      cost: 'free',
      fields: ['diffStats'],
    },
    {
      fetched: 'Folded from the diffs that walk carried, so an absent capability publishes zero rather than nothing', // biome-ignore format: the fetch table reads a row at a time
      cost: 'free',
      fields: ['totalLinesAdded', 'totalLinesDeleted', 'fileTypeCounts'],
    },
    { fetched: 'The span between the two timestamps that walk carried', cost: 'free', fields: ['mergeDurationSeconds'] }, // biome-ignore format: the fetch table reads a row at a time
    { fetched: 'One request for the milestone and a page of the pipelines, comments and commits of fifty of a project\u2019s merge requests, and a walk on for a record whose page promised more', cost: 'batched', fields: ['pipelineCount', 'pipelineDuration', 'pipelineStatusCounts', 'jobCount', 'failedJobCount', 'milestone'] }, // biome-ignore format: the fetch table reads a row at a time
    { fetched: 'Selected on those same requests, and only for a merge request the verdict published', cost: 'batched', fields: ['commentCounts', 'commitCounts', 'labels'] }, // biome-ignore format: the fetch table reads a row at a time
    verdict(['private'], 'project'),
  ],
};

const REVIEWED_MERGE_REQUESTS: Fetching = {
  sources: [
    ...MERGE_REQUESTS.sources,
    { fetched: 'The reader\u2019s latest approval the contributions walk read, matched to the merge request in memory', cost: 'free', fields: ['approvedAt'] }, // biome-ignore format: the fetch table reads a row at a time
  ],
};

const FETCHING: Record<PublishedFile, Record<string, Fetching>> = {
  run_capabilities: {
    run_capabilities: {
      sources: [
        {
          fetched: 'A probe for one field of the instance\u2019s schema, one document per field in one envelope so a rejection names it', // biome-ignore format: the fetch table reads a row at a time
          cost: 'free',
          fields: ['issueWeight', 'issueBlocking'],
        },
        {
          fetched: 'Two such probes, since an instance answering only one still takes the path that asks for neither',
          cost: 'free',
          fields: ['epics'],
        },
        {
          fetched: 'Which class the run\u2019s token is, off one REST call for the token itself and a second where that route is for another class', // biome-ignore format: the fetch table reads a row at a time
          cost: 'free',
          fields: ['diffStats'],
        },
        { fetched: 'Those same two probes, and that same token class', cost: 'free', fields: ['assignedEpics'] },
        {
          fetched: 'Nothing: the run was told which work to gather before it asked the instance anything',
          cost: 'free',
          fields: ['privateWork'],
        },
        {
          fetched:
            'Whether the Events API answered any contribution, or the run holds no merge request or issue it would have',
          cost: 'free',
          fields: ['activityEvents'],
        },
        {
          fetched: 'A probe for a field 19.6 brought, in that same envelope, and that same token class',
          cost: 'free',
          fields: ['achievements'],
        },
      ],
    },
  },
  user_info: {
    user_info: {
      sources: [
        {
          fetched: 'One query for the reader\u2019s own profile, which is the whole of what this file costs',
          cost: 'free',
          fields: ['id', 'username', 'name', 'avatarUrl', 'webUrl', 'joinedAt', 'bio'],
        },
      ],
    },
  },
  epics: {
    epics: {
      sources: [
        {
          fetched: 'One request for the details of five of a group\u2019s epics of the year, which is where an epic\u2019s every fact comes from', // biome-ignore format: the fetch table reads a row at a time
          cost: 'batched',
          fields: ['id', 'groupId', 'createdAt', 'closedAt', 'state', 'confidential', 'title', 'webUrl', 'groupFullPath', 'authorUsername', 'labels'], // biome-ignore format: the fetch table reads a row at a time
        },
        { fetched: 'Which of the two group walks found the epic', cost: 'free', fields: ['epicTypes'] },
        { fetched: 'A page of comments selected on that same query, and a walk on for an epic whose page promised more', cost: 'batched', fields: ['commentCount', 'commentCounts'] }, // biome-ignore format: the fetch table reads a row at a time
        verdict(['private'], 'group'),
      ],
      readBack: {
        authorUsername: PUBLISH_CHECK,
      },
    },
  },
  issues: {
    issues: {
      sources: [
        {
          fetched: 'The issues connection on the user, walked a month at a time as author and as assignee',
          cost: 'free',
          fields: ['projectId', 'createdAt', 'closedAt', 'weight', 'state', 'milestone', 'confidential', 'iid', 'assigneeUsernames', 'id', 'issueId', 'title', 'webUrl', 'authorUsername', 'labels'], // biome-ignore format: the fetch table reads a row at a time
        },
        { fetched: 'Whether the issue has one, off a selection on that same walk', cost: 'free', fields: ['hasBlockingIssues', 'hasEpic'] }, // biome-ignore format: the fetch table reads a row at a time
        { fetched: 'Which of the two walks found the issue', cost: 'free', fields: ['issueTypes'] },
        {
          fetched: 'The same project lookup the verdict makes, which the walk selects none of',
          cost: 'once per project',
          fields: ['projectName', 'projectFullPath'],
        },
        { fetched: 'One request for a page of the comments of a hundred of a project\u2019s issues, and a walk on for an issue whose page promised more', cost: 'batched', fields: ['commentCount', 'commentCounts'] }, // biome-ignore format: the fetch table reads a row at a time
        verdict(['private'], 'project'),
      ],
      readBack: {
        assigneeUsernames: PUBLISH_CHECK,
      },
    },
  },
  contributions: {
    contributions: {
      sources: [
        {
          fetched: 'The Events API on the user, walked a month at a time a hundred events a page, keeping what GitLab\u2019s contribution calendar counts', // biome-ignore format: the fetch table reads a row at a time
          cost: 'free',
          fields: ['createdAt', 'action'],
        },
      ],
    },
  },
  awards: {
    awards: {
      sources: [
        {
          fetched: 'The awards connection on the user, a hundred a page, leaving out those the reader hides on their profile', // biome-ignore format: the fetch table reads a row at a time
          cost: 'free',
          fields: ['createdAt', 'showOnProfile', 'name', 'description', 'avatarUrl', 'groupFullPath'],
        },
      ],
    },
  },
  assigned_merge_requests: { mergeRequests: MERGE_REQUESTS },
  reviewed_merge_requests: { mergeRequests: REVIEWED_MERGE_REQUESTS },
  authored_merge_requests: { mergeRequests: MERGE_REQUESTS },
};

export const fetchingOf = (file: PublishedFile, collection: string): Fetching | undefined =>
  FETCHING[file]?.[collection];

export const sourceOf = (file: PublishedFile, collection: string, field: string): Source | undefined =>
  fetchingOf(file, collection)?.sources.find((source) => source.fields.includes(field));

export const declared = (): { file: PublishedFile; collection: string; fields: string[] }[] =>
  Object.entries(FETCHING).flatMap(([file, collections]) =>
    Object.entries(collections).map(([collection, { sources, readBack }]) => ({
      file: file as PublishedFile,
      collection,
      fields: [...sources.flatMap(({ fields }) => fields), ...Object.keys(readBack ?? {})],
    })),
  );
