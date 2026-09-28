import { createServer, type IncomingMessage } from 'node:http';
import type { TokenAuth } from '~/cli/client';
import { buildFixtures } from '~/cli/fixtures/builders';
import { buildWorld, DEMO_SEED, DEMO_USERNAME } from '~/cli/fixtures/world';
import { MERGE_REQUEST_VARIANTS } from '~/cli/merge_request/merge_request_variants';
import { ApiRequestError } from '~/cli/run/request_failure';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import {
  CALIBRATED_WORLD,
  type WorldEpic,
  type WorldIssue,
  type WorldMergeRequest,
  type WorldProject,
} from '~/cli/testing/world';
import { GRANT } from '~/service/authorising/authorisation';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { INSTANCE_PORT, instanceUrl, REVOKED_PATH, THE_APPLICATION, type Token, tokenIn } from './instance';

const PORT = Number(process.env.PORT ?? INSTANCE_PORT);

/** Unanswered, Chromium asks the preflight again five seconds later, and a gather is hundreds of requests. */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, private-token',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-max-age': '600',
};

const GRAPHQL = '/api/graphql';

/** The world `pnpm store:seed` generates last, with the year it takes by default. */
const SEEDED_WORLD = buildWorld({
  year: new Date().getFullYear(),
  username: DEMO_USERNAME,
  instanceUrl: instanceUrl(PORT),
  capabilities: EVERY_CAPABILITY,
  seed: DEMO_SEED,
});

// Straight after the world: both draw off the one generator the seed reset.
const SEEDED = buildFixtures(SEEDED_WORLD);

const SEEDED_PROJECTS: WorldProject[] = SEEDED_WORLD.projects.map(({ gid, numericId, name, fullPath, group }) => ({
  id: numericId,
  gid,
  name,
  fullPath,
  visibility: 'public',
  group: { id: group.numericId, gid: group.gid, fullPath: group.fullPath, visibility: 'public' },
}));

const projectBy = new Map(SEEDED_PROJECTS.map((project) => [project.gid, project]));
const groupBy = new Map(SEEDED_PROJECTS.map(({ group }) => [group.fullPath, group]));

const seeded = <Held>(found: Held | undefined, what: string): Held => {
  if (found === undefined) throw new Error(`The seeded report names ${what}, which the seeded world does not hold`);
  return found;
};

const numberIn = (webUrl: string): string => webUrl.slice(webUrl.lastIndexOf('/') + 1);

const SEEDED_ISSUES: WorldIssue[] = SEEDED.issues.publicIssues.map((issue) => ({
  gid: issue.id,
  iid: issue.iid,
  variant: 'Related',
  project: seeded(projectBy.get(issue.projectId), 'a project'),
  title: issue.title,
  createdAt: issue.createdAt,
  closedAt: issue.closedAt,
  state: issue.closedAt === null ? 'opened' : 'closed',
  confidential: false,
  author: issue.authorUsername,
  assignees: issue.assigneeUsernames,
  weight: null,
  labels: [],
  milestone: null,
  noteAuthors: [],
  epic: undefined,
  links: [],
  relatedMergeRequests: [],
}));

const aMergeRequest = (
  { gid, webUrl, projectId }: { gid: string; webUrl: string; projectId: string },
  author: string,
  reviewers: readonly string[],
): WorldMergeRequest => ({
  gid,
  iid: numberIn(webUrl),
  variant: 'Related',
  project: seeded(projectBy.get(projectId), 'a project'),
  title: '',
  createdAt: '',
  mergedAt: '',
  author,
  reviewers,
  diffStats: [],
  labels: [],
  milestone: null,
  noteAuthors: [],
  commitAuthors: [],
  pipelines: [],
  relatedIssues: [],
});

const inBuckets = MERGE_REQUEST_VARIANTS.flatMap(({ file }) => SEEDED[file].publicMergeRequests);

const SEEDED_MERGE_REQUESTS: WorldMergeRequest[] = [
  ...inBuckets.map((mr) => aMergeRequest({ gid: mr.mrId, ...mr }, mr.authorUsername, mr.reviewerUsernames)),
  ...SEEDED.network_graph.mergeRequests.flatMap((node) =>
    node.isPrivate || inBuckets.some(({ mrId }) => mrId === node.id)
      ? []
      : [aMergeRequest({ gid: node.id, webUrl: node.webUrl, projectId: node.projectGid }, '', [])],
  ),
];

const SEEDED_EPICS: WorldEpic[] = SEEDED.epics.publicEpics.map((epic) => ({
  gid: epic.id,
  iid: numberIn(epic.webUrl),
  group: seeded(groupBy.get(epic.groupFullPath), 'a group'),
  title: epic.title,
  createdAt: epic.createdAt,
  author: epic.authorUsername,
  participants: epic.participantUsernames,
  noteAuthors: [],
}));

const world = gitlabDouble(
  { ...NOTHING_FOREIGN_IS_READABLE, oauthToken: true },
  {
    ...CALIBRATED_WORLD,
    instanceUrl: instanceUrl(PORT),
    groups: [...CALIBRATED_WORLD.groups, ...new Map(SEEDED_PROJECTS.map(({ group }) => [group.gid, group])).values()],
    projects: [...CALIBRATED_WORLD.projects, ...SEEDED_PROJECTS],
    issues: [...SEEDED_ISSUES, ...CALIBRATED_WORLD.issues],
    mergeRequests: [...SEEDED_MERGE_REQUESTS, ...CALIBRATED_WORLD.mergeRequests],
    epics: [...SEEDED_EPICS, ...CALIBRATED_WORLD.epics],
  },
);

/** Every token handed back, so a spec can ask whether one reached here rather than only left. */
const revoked: string[] = [];

/** Whole, rather than on the request: a body the browser dropped halfway is not one this answered. */
const bodyOf = (request: IncomingMessage): Promise<string> =>
  new Promise((whole) => {
    let held = '';

    request.on('data', (chunk) => {
      held += String(chunk);
    });
    request.on('end', () => whole(held));
  });

interface Answer {
  readonly status: number;
  readonly body: unknown;
}

/** The double refuses the way an instance does, so the refusal is answered the way one answers it. */
const refusal = (error: unknown): Answer => {
  if (!(error instanceof ApiRequestError)) return { status: 500, body: { message: String(error) } };

  // A GraphQL refusal is a 200 carrying errors, which is the shape the client reads them out of.
  const body = error.graphQLErrors.length > 0 ? { errors: error.graphQLErrors } : { message: error.message };

  return { status: error.status ?? 500, body };
};

/** The double answers off a world in memory and reads no signal, so this is one that never fires. */
const noDeadline = (): AbortSignal => new AbortController().signal;

const PACE_MS = 20;

const gathered = async (request: IncomingMessage, url: string, pathname: string): Promise<Answer> => {
  // Which header the token arrived in, which is what Doorkeeper's own route turns on.
  const auth: TokenAuth = request.headers.authorization === undefined ? 'private-token' : 'bearer';

  await new Promise((paced) => setTimeout(paced, PACE_MS));
  try {
    if (pathname !== GRAPHQL) return { status: 200, body: await world.rest(url, noDeadline(), auth) };

    const asked = JSON.parse(await bodyOf(request));

    return { status: 200, body: { data: await world.gql(asked.query, asked.variables ?? {}, noDeadline()) } };
  } catch (error) {
    return refusal(error);
  }
};

/** Doorkeeper describes a token it issued, under each field's deprecated alias as well. */
const tokenInfo = ({ issued, account, secondsLeft }: Token): Record<string, unknown> | undefined =>
  issued === 'personal'
    ? undefined
    : {
        resource_owner_id: account,
        scope: [GRANT],
        scopes: [GRANT],
        expires_in: secondsLeft,
        expires_in_seconds: secondsLeft,
        application: { uid: issued === 'here' ? THE_APPLICATION : 'another-application' },
        created_at: Math.floor(Date.now() / 1000),
      };

const personalAccessToken = ({ account }: Token): Record<string, unknown> => ({
  id: account,
  name: 'gitlab-rebased',
  revoked: false,
  created_at: '2020-01-01T00:00:00Z',
  scopes: [GRANT],
  user_id: account,
  last_used_at: null,
  active: true,
  expires_at: null,
  granular: false,
});

const server = createServer((request, response) => {
  const answer = (status: number, body: unknown): void => {
    response.writeHead(status, { ...CORS, 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  };

  if (request.method === 'OPTIONS') {
    response.writeHead(204, CORS);
    response.end();
    return;
  }

  const url = new URL(request.url ?? '/', instanceUrl(PORT));
  const { pathname } = url;

  if (pathname === REVOKED_PATH) {
    answer(200, { revoked });
    return;
  }

  if (pathname === '/oauth/revoke') {
    void bodyOf(request).then((form) => {
      const token = new URLSearchParams(form).get('token');

      if (token !== null) revoked.push(token);
      answer(200, {});
    });
    return;
  }

  // GitLab's own API reads either header, and Doorkeeper a bearer one alone.
  const bearer = request.headers.authorization?.replace(/^Bearer /, '');
  const presented = bearer ?? request.headers['private-token'];
  const held = tokenIn(typeof presented === 'string' ? presented : '');

  if (held === undefined) {
    answer(401, { message: '401 Unauthorized' });
    return;
  }

  if (pathname === '/oauth/token/info') {
    const described = bearer === undefined ? undefined : tokenInfo(held);

    if (described === undefined) answer(401, { error: 'invalid_token' });
    else answer(200, described);
    return;
  }

  if (pathname === '/api/v4/personal_access_tokens/self') {
    if (held.issued === 'personal') answer(200, personalAccessToken(held));
    else answer(400, { error: 'This endpoint requires token type to be a personal access token' });
    return;
  }

  if (pathname === '/api/v4/user') {
    answer(200, {
      id: held.account,
      username: held.username,
      name: 'A Signed In Viewer',
      avatar_url: null,
      web_url: `${instanceUrl(PORT)}/${held.username}`,
      created_at: '2020-01-01T00:00:00Z',
      bio: '',
    });
    return;
  }

  if (pathname !== GRAPHQL && !pathname.startsWith('/api/v4/')) {
    answer(404, { message: '404 Not Found' });
    return;
  }

  void gathered(request, url.href, pathname).then(({ status, body }) => answer(status, body));
});

server.listen(PORT);
