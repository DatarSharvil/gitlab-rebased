import {
  defaultFieldResolver,
  type ExecutionResult,
  execute,
  GraphQLError,
  type GraphQLFieldResolver,
  getOperationAST,
  parse,
  specifiedRules,
  type ValidationRule,
  validate,
} from 'graphql';
import {
  type Answered,
  around,
  charactersIn,
  GitLabApiClient,
  type GitLabTransport,
  type Heard,
  LAST_NEXT_PAGE,
  type Operation,
  type TokenAuth,
} from '../client';
import { ApiRequestError, requestFailure, requestLabel } from '../run/request_failure';
import { pageFrom } from './connections';
import { GITLAB_SCHEMA } from './gitlab_schema';
import { type CapturedResponse, clientErrorFrom } from './graphql_responses';
import { NOT_A_PERSONAL_ACCESS_TOKEN, NOT_AN_OAUTH_TOKEN, OAUTH_TOKEN_INFO } from './token_endpoints';
import type {
  World,
  WorldAchievement,
  WorldEpic,
  WorldGroup,
  WorldIssue,
  WorldMergeRequest,
  WorldProject,
} from './world';
import { WORLD } from './world';

export interface DoubleOptions {
  unreachable?: readonly { readonly gid: string }[];
  ciUnreadable?: readonly { readonly gid: string }[];
  nullRoots?: readonly string[];
  refusedRoutes?: readonly ('/groups/:group' | '/projects/:project')[];
  granularToken?: boolean;
  /** Described by Doorkeeper's route alone: the personal access token route is for a token of another class. */
  oauthToken?: boolean;
  /** Rejected by the validator, as a Community Edition instance rejects an enterprise field. */
  absentFields?: readonly `${string}.${string}`[];
  rateLimited?: {
    readonly every: number;
    readonly times: number;
    readonly headers: (at: number) => Record<string, string>;
  };
}

type Args = Record<string, unknown>;

type Resolver<TSource> = (source: TSource, args: Args) => unknown;

type Resolvers<TSource> = Readonly<Record<string, Resolver<TSource>>>;

const REFUSED = (route: string): ApiRequestError =>
  new ApiRequestError(`403 Forbidden — insufficient_granular_scope [insufficient_granular_scope] (${route})`, {
    status: 403,
  });

const NOT_FOUND = new ApiRequestError('404 Not Found', { status: 404 });

const WITHHELD = Symbol('withheld');

const NO_SUCH_ROUTE = (pathname: string): ApiRequestError =>
  new ApiRequestError(`The GitLab double has no answer for ${pathname}`, { status: 501 });

const absentFrom =
  (absent: readonly string[]): ValidationRule =>
  (context) => ({
    Field(node) {
      const typeName = context.getParentType()?.name;
      const fieldName = node.name.value;
      if (!absent.includes(`${typeName}.${fieldName}`)) return;

      context.reportError(
        new GraphQLError(`Field '${fieldName}' doesn't exist on type '${typeName}'`, {
          nodes: node,
          extensions: { code: 'undefinedField', typeName, fieldName },
        }),
      );
    },
  });

const byRef = <T extends { readonly id: number; readonly gid: string; readonly fullPath: string }>(
  records: readonly T[],
) => new Map(records.flatMap((record) => [String(record.id), record.gid, record.fullPath].map((ref) => [ref, record])));

export const THE_SUBJECT_ID = 'gid://gitlab/User/1';

export const gitlabDouble = (
  {
    unreachable = [],
    ciUnreadable = [],
    nullRoots = [],
    refusedRoutes = [],
    granularToken = false,
    oauthToken = false,
    absentFields = [],
    rateLimited,
  }: DoubleOptions = {},
  world: World = WORLD,
): GitLabTransport => {
  const withheld = new Set(unreachable.map(({ gid }) => gid));
  const ciHidden = new Set(ciUnreadable.map(({ gid }) => gid));
  const readable = <T extends { readonly gid: string }>(record: T | undefined): T | null =>
    record === undefined || withheld.has(record.gid) ? null : record;

  const projects = byRef(world.projects);
  const groups = byRef(world.groups);
  const byIid = <T extends { readonly iid: string; readonly gid: string }>(
    records: readonly T[],
    within: (record: T) => { readonly fullPath: string },
  ) => {
    const held = new Map(records.map((record) => [`${within(record).fullPath}#${record.iid}`, record]));
    return ({ fullPath }: { readonly fullPath: string }, iids: unknown): T[] =>
      (iids as string[]).flatMap((iid) => readable(held.get(`${fullPath}#${iid}`)) ?? []);
  };
  const issuesIn = byIid(world.issues, ({ project }) => project);
  const mergeRequestsIn = byIid(world.mergeRequests, ({ project }) => project);
  const epicsIn = byIid(world.epics, ({ group }) => group);

  const connection = (nodes: readonly unknown[], { after, first }: Args) => ({
    ...pageFrom(nodes, after, first),
    count: nodes.length,
  });
  const named = (username: string) => ({ username });
  const between = (at: string, after: unknown = at, before: unknown = at) =>
    Date.parse(String(after)) <= Date.parse(at) && Date.parse(at) <= Date.parse(String(before));
  const mergeRequestsOf = (variant: WorldMergeRequest['variant'], { mergedAfter, mergedBefore }: Args) =>
    world.mergeRequests.filter((mr) => mr.variant === variant && between(mr.mergedAt, mergedAfter, mergedBefore));
  const epicsOf = (group: WorldGroup, variant: WorldEpic['variant'], { createdAfter, createdBefore }: Args) =>
    world.epics.filter(
      (epic) =>
        epic.group.fullPath === group.fullPath &&
        epic.variant === variant &&
        between(epic.createdAt, createdAfter, createdBefore),
    );

  const profile = {
    id: THE_SUBJECT_ID,
    username: world.username,
    name: 'A Test User',
    avatarUrl: `${world.instanceUrl}/uploads/avatar.png`,
    webUrl: `${world.instanceUrl}/${world.username}`,
    createdAt: `${world.year - 3}-01-01T00:00:00Z`,
    bio: '',
  };

  const discussed = {
    author: ({ author }: { author: string }) => named(author),
    notes: ({ noteAuthors }: { noteAuthors: readonly string[] }, args: Args) =>
      connection(
        noteAuthors.map((username) => ({ internal: false, author: named(username) })),
        args,
      ),
  };

  const tracked = {
    ...discussed,
    milestone: ({ milestone }: { milestone: string | null }) => (milestone === null ? null : { title: milestone }),
    labels: ({ labels }: { labels: readonly string[] }, args: Args) =>
      connection(
        labels.map((title) => ({ title })),
        args,
      ),
  };

  const resolvers: {
    readonly Query: Resolvers<undefined>;
    readonly User: Resolvers<{ username: string }>;
    readonly Group: Resolvers<WorldGroup>;
    readonly Epic: Resolvers<WorldEpic>;
    readonly WorkItem: Resolvers<WorldEpic>;
    readonly Project: Resolvers<WorldProject>;
    readonly Issue: Resolvers<WorldIssue>;
    readonly MergeRequest: Resolvers<WorldMergeRequest>;
    readonly Achievement: Resolvers<WorldAchievement>;
  } = {
    Query: {
      user: () => profile,
      users: (_, args) => connection((args.usernames as string[]).map(named), args),
      issues: (_, args) =>
        connection(
          world.issues.filter(
            ({ variant, createdAt }) =>
              variant === (args.authorUsername === undefined ? 'Assigned' : 'Authored') &&
              between(createdAt, args.createdAfter, args.createdBefore),
          ),
          args,
        ),
      project: (_, { fullPath }) => readable(projects.get(String(fullPath))),
      projects: (_, args) =>
        connection(
          (args.ids as string[]).map((id) => readable(projects.get(id))).filter((project) => project !== null),
          args,
        ),
      group: (_, { fullPath }) => readable(groups.get(String(fullPath))),
    },
    User: {
      createdAt: () => profile.createdAt,
      groupCount: () => 1,
      groupMemberships: (_, args) =>
        connection(
          world.memberships.flatMap((group) => (readable(group) ? [{ group }] : [])),
          args,
        ),
      authoredMergeRequests: (_, args) => connection(mergeRequestsOf('Authored', args), args),
      reviewRequestedMergeRequests: (_, args) => connection(mergeRequestsOf('Reviewed', args), args),
      assignedMergeRequests: (_, args) => connection(mergeRequestsOf('Assigned', args), args),
      userAchievements: (_, args) =>
        connection(
          world.awards.filter(({ showOnProfile }) => showOnProfile || args.includeHidden === true),
          args,
        ),
      achievementCounts: (_, args) => connection([], args),
    },
    Group: {
      epic: (group, { iid }) => epicsIn(group, [iid])[0] ?? null,
      epics: (group, args) =>
        connection(args.iids ? epicsIn(group, args.iids) : epicsOf(group, 'Authored', args), args),
      workItems: (group, args) => connection(epicsOf(group, 'Assigned', args), args),
    },
    Epic: {
      ...discussed,
      state: () => 'opened',
      webUrl: (epic) => `${world.instanceUrl}/groups/${epic.group.fullPath}/-/epics/${epic.iid}`,
      confidential: (epic) => epic.confidential ?? false,
      labels: (_, args) => connection([], args),
    },
    WorkItem: {
      id: (epic) => epic.gid.replace('/Epic/', '/WorkItem/'),
    },
    Project: {
      issue: (project, { iid }) => issuesIn(project, [iid])[0] ?? null,
      issues: (project, args) => connection(issuesIn(project, args.iids), args),
      mergeRequest: (project, { iid }) => mergeRequestsIn(project, [iid])[0] ?? null,
      mergeRequests: (project, args) => connection(mergeRequestsIn(project, args.iids), args),
      jobs: (project, args) => (ciHidden.has(project.gid) ? null : connection([], args)),
    },
    Issue: {
      ...tracked,
      webUrl: (issue) => `${world.instanceUrl}/${issue.project.fullPath}/-/issues/${issue.iid}`,
      projectId: (issue) => String(issue.project.id),
      assignees: (issue, args) => connection(issue.assignees.map(named), args),
      blockedByIssues: (_, args) => connection([], args),
    },
    Achievement: {
      namespace: ({ group }) => (group === null ? null : readable(group)),
    },
    MergeRequest: {
      ...tracked,
      webUrl: (mr) => `${world.instanceUrl}/${mr.project.fullPath}/-/merge_requests/${mr.iid}`,
      commitCount: (mr) => mr.commitAuthors.length,
      reviewers: (mr, args) => connection(mr.reviewers.map(named), args),
      commits: (mr, args) =>
        connection(
          mr.commitAuthors.map((username) => ({ author: named(username) })),
          args,
        ),
      pipelines: (mr, args) =>
        mr.sourceProjectDeleted ? null : connection(ciHidden.has(mr.project.gid) ? [] : mr.pipelines, args),
    },
  };

  const fieldResolver: GraphQLFieldResolver<unknown, unknown> = (source, args, context, info) => {
    const resolve = (resolvers as Readonly<Record<string, Resolvers<unknown>>>)[info.parentType.name]?.[info.fieldName];
    if (resolve !== undefined) return resolve(source, args);
    if (info.fieldName === 'id' && typeof source === 'object' && source !== null && 'gid' in source) return source.gid;
    return defaultFieldResolver(source, args, context, info);
  };

  const rules = [...specifiedRules, absentFrom(absentFields)];
  const gql = async <T>(source: string, variables: Record<string, unknown>): Promise<T> => {
    const document = parse(source);
    const invalid = validate(GITLAB_SCHEMA, document, rules);
    const result: ExecutionResult =
      invalid.length > 0
        ? { errors: invalid }
        : await execute({ schema: GITLAB_SCHEMA, document, variableValues: variables, fieldResolver });
    const body = JSON.stringify(result);
    const { data, errors } = JSON.parse(body) as Omit<CapturedResponse, 'status' | 'body'>;

    if (errors !== undefined) throw await requestFailure({ gql: clientErrorFrom({ status: 200, data, errors, body }) });
    if (!nullRoots.includes(getOperationAST(document)?.name?.value ?? '')) return data as T;
    return Object.fromEntries(Object.keys(data as object).map((root) => [root, null])) as T;
  };

  const envelope = async (operations: readonly Operation[]): Promise<Answered[]> => {
    if (charactersIn(operations) > GitLabApiClient.ENVELOPE_CHARACTERS) {
      throw new ApiRequestError('422 Unprocessable Entity', { status: 422 });
    }
    return Promise.all(
      operations.map(({ query, variables }) =>
        gql(query, variables).then(
          (data) => ({ data }),
          (error: ApiRequestError) => ({ error }),
        ),
      ),
    );
  };

  const restProfile = {
    id: Number(THE_SUBJECT_ID.split('/').pop()),
    username: profile.username,
    name: profile.name,
    bio: profile.bio,
    avatar_url: profile.avatarUrl,
    web_url: profile.webUrl,
    created_at: profile.createdAt,
  };

  const groupDetails = (group: WorldGroup) => ({
    id: group.id,
    full_path: group.fullPath,
    visibility: group.visibility,
    parent_id: null,
    share_with_group_lock: group.shareWithGroupLock ?? false,
    ip_restriction_ranges: group.ipRestrictionRanges ?? null,
  });

  const projectDetails = (project: WorldProject) => ({
    id: project.id,
    name: project.name,
    path_with_namespace: project.fullPath,
    visibility: project.visibility,
    avatar_url: null,
    issues_access_level: project.features?.issues ?? 'enabled',
    repository_access_level: project.features?.repository ?? 'enabled',
    merge_requests_access_level: project.features?.merge_requests ?? 'enabled',
  });

  const detailsOf = <T extends { readonly gid: string }>(record: T | undefined, details: (record: T) => unknown) =>
    record && (readable(record) ? details(record) : WITHHELD);

  const ROUTES: Readonly<Record<string, (ref: string, auth: TokenAuth) => unknown>> = {
    user: () => restProfile,
    'users/:ref': (ref) => (ref === String(restProfile.id) ? restProfile : undefined),
    'personal_access_tokens/self': () => {
      if (oauthToken) throw NOT_A_PERSONAL_ACCESS_TOKEN;
      return { granular: granularToken };
    },
    // Doorkeeper reads the token out of a bearer header, so a request carrying it elsewhere has none.
    'oauth/token/info': (_, auth) => {
      if (!oauthToken || auth !== 'bearer') throw NOT_AN_OAUTH_TOKEN;
      return OAUTH_TOKEN_INFO;
    },
    'groups/:ref': (ref) => detailsOf(groups.get(ref), groupDetails),
    'projects/:ref': (ref) => detailsOf(projects.get(ref), projectDetails),
  };

  const readableProjects = new Set(world.projects.filter(readable).map(({ id }) => id));
  const events = world.events
    .map(({ project, ...event }, at) => ({ id: at + 1, ...event, project_id: project?.id ?? null }))
    .sort((one, other) => other.created_at.localeCompare(one.created_at));

  // GitLab drops what the reader may not see after it pages, so a page comes back short and the walk goes on.
  const eventsPage = ({ searchParams }: URL, heard: Heard | undefined) => {
    const [page, perPage] = [Number(searchParams.get('page')), Number(searchParams.get('per_page'))];
    const [after, before] = [searchParams.get('after') ?? '', searchParams.get('before') ?? ''];
    const within = events.filter(({ created_at: at }) => at.slice(0, 10) > after && at.slice(0, 10) < before);
    const more = page * perPage < within.length && page < LAST_NEXT_PAGE;

    // GitLab counts before it drops what the reader may not see, and sends no X-Total from 10,000 on.
    const total: Record<string, string> = within.length < 10_000 ? { 'x-total': String(within.length) } : {};

    heard?.(new Headers({ 'x-next-page': more ? String(page + 1) : '', ...total }));
    return within
      .slice((page - 1) * perPage, page * perPage)
      .filter(({ project_id }) => project_id === null || readableProjects.has(project_id));
  };

  const rest = async <T>(url: string, _signal: AbortSignal, auth: TokenAuth, heard?: Heard): Promise<T> => {
    const route = requestLabel({ rest: url });
    const { pathname } = new URL(url);
    if (route === 'REST /users/:user/events') return eventsPage(new URL(url), heard) as T;
    const path = pathname.endsWith('/oauth/token/info') ? 'oauth/token/info' : (pathname.split('/api/v4/')[1] ?? '');
    // Decoded one segment at a time: a project path is one encoded segment, and decoding the whole makes it two.
    const [collection, ref = '', ...deeper] = path.split('/').map((segment) => decodeURIComponent(segment));
    const answer = ROUTES[path] ?? (deeper.length === 0 && ref !== '' ? ROUTES[`${collection}/:ref`] : undefined);

    if (answer === undefined) throw NO_SUCH_ROUTE(pathname);
    const answered = refusedRoutes.some((refused) => route === `REST ${refused}`) ? WITHHELD : answer(ref, auth);
    if (answered === WITHHELD) throw REFUSED(route);
    if (answered === undefined) throw NOT_FOUND;
    return answered as T;
  };

  let asked = 0;
  let limited = 0;
  const unlessLimited = async <T>(answer: () => Promise<T>): Promise<T> => {
    asked += 1;
    if (rateLimited === undefined || asked % rateLimited.every !== 0 || limited >= rateLimited.times) return answer();
    limited += 1;
    const headers = rateLimited.headers(Date.now());

    throw await requestFailure({ rest: new Response('Retry later\n', { status: 429, statusText: 'Too Many Requests', headers }) }); // biome-ignore format: one response a line
  };

  return around({ gql, envelope, rest }, (send, signal) => unlessLimited(() => send(signal)));
};

export const NOTHING_FOREIGN_IS_READABLE: DoubleOptions = {
  unreachable: [WORLD.closedProject, WORLD.closedGroup],
};
