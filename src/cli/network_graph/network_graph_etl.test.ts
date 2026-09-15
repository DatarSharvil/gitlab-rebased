import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import {
  networkGraphEpicSchema,
  networkGraphIssueSchema,
  networkGraphMRSchema,
  privateNetWorkGraphMRSchema,
  privateNetworkGraphEpicSchema,
  privateNetworkGraphIssueSchema,
} from '~/shared/networkGraphSchema';
import { GitLabApiClient, type GitLabTransport } from '../client';
import { GitLabETL } from '../etl';
import { Logger } from '../logger';
import { askedFor } from '../testing/asked_for';
import { collectStrings } from '../testing/collect_strings';
import { PAGE_SIZE } from '../testing/connections';
import { permissiveDependencies, testConfig } from '../testing/etl_harness';
import { type DoubleOptions, gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type World } from '../testing/world';
import { gitLabNetworkSchema, NetworkGraphETLProcessor } from './network_graph_etl';
import { query as epicHierarchyQuery, epicIssuesQuery } from './queries/epic_hierarchy';
import { type IssueToMRsResponse, query as issueToMRsQuery } from './queries/issue_to_mrs';
import { linkedWorkItemsQuery } from './queries/linked_issues';

class TestableNetworkGraphETLProcessor extends NetworkGraphETLProcessor {
  runValidate(data: z.infer<typeof gitLabNetworkSchema>) {
    return this.validate(data);
  }
}

const aPrivateIssueNode = () => ({
  id: 'gid://gitlab/Issue/100',
  isPrivate: true as const,
  isDirectlyRelatedToUser: true,
  projectGid: 'gid://gitlab/Project/1',
  issueType: ['NA' as const],
  epicId: undefined,
});

const aPrivateEpicNode = () => ({
  id: 'gid://gitlab/Epic/100',
  isPrivate: true as const,
  isDirectlyRelatedToUser: true,
  parentId: undefined,
  epicType: ['NA' as const],
});

const aPrivateMRNode = () => ({
  id: 'gid://gitlab/MergeRequest/100',
  isPrivate: true as const,
  isDirectlyRelatedToUser: true,
  projectGid: 'gid://gitlab/Project/1',
  issueIds: [],
  mrType: ['Unrelated' as const],
});

describe('private network graph nodes', () => {
  it('accept the shape the processor builds', () => {
    expect(privateNetworkGraphIssueSchema.safeParse(aPrivateIssueNode()).success).toBe(true);
    expect(privateNetworkGraphEpicSchema.safeParse(aPrivateEpicNode()).success).toBe(true);
    expect(privateNetWorkGraphMRSchema.safeParse(aPrivateMRNode()).success).toBe(true);
  });

  it('do not become writable again by declaring the key on the shared block', () => {
    // A declaration alone emits nothing, so the only mutation that means anything writes the
    // value too - which is what the union has to refuse.
    expect(networkGraphEpicSchema.safeParse({ ...aPrivateEpicNode(), groupId: 'gid://gitlab/Group/1' }).success).toBe(
      false,
    );
  });

  it('are not rescued by the union picking the public branch instead', () => {
    const result = networkGraphIssueSchema.safeParse({
      ...aPrivateIssueNode(),
      title: 'A confidential issue title',
    });
    expect(result.success).toBe(false);
  });
});

describe('gitLabNetworkSchema', () => {
  it('fails the whole graph when one private node carries content', () => {
    const result = gitLabNetworkSchema.safeParse({
      epics: [],
      issues: [{ ...aPrivateIssueNode(), title: 'A confidential issue title' }],
      mergeRequests: [],
    });
    expect(result.success).toBe(false);
  });
});

const aPublicIssueNode = (webUrl: string) => ({
  ...aPrivateIssueNode(),
  isPrivate: false as const,
  confidential: false as const,
  title: 'An ordinary issue title',
  webUrl,
  projectFullPath: 'open-group/open-project',
  linkedIssueIds: ['gid://gitlab/Issue/101'],
});

const aPublicEpicNode = (webUrl: string) => ({
  ...aPrivateEpicNode(),
  isPrivate: false as const,
  confidential: false as const,
  title: 'An ordinary epic title',
  webUrl,
});

const aPublicMRNode = (webUrl: string) => ({
  ...aPrivateMRNode(),
  isPrivate: false as const,
  projectVisibility: 'public' as const,
  title: 'An ordinary merge request title',
  webUrl,
  projectFullPath: 'open-group/open-project',
});

// What `process()` runs after transform. The graph's three node types share one URL schema, so all
// three reach `load()` through this one call.
const publish = (webUrl: string) =>
  new TestableNetworkGraphETLProcessor({ ...permissiveDependencies(), saveToDisk: false }).runValidate({
    epics: [aPublicEpicNode(webUrl)],
    issues: [aPublicIssueNode(webUrl)],
    mergeRequests: [aPublicMRNode(webUrl)],
  });

describe('public network graph nodes', () => {
  it('name nobody: the graph carries no author or reviewer on either branch', () => {
    for (const content of [{ authorUsername: 'a-colleague' }, { reviewerUsernames: ['a-colleague'] }]) {
      const result = networkGraphMRSchema.safeParse({ ...aPublicMRNode('https://gitlab.example.com/x'), ...content });
      expect(result.success, `expected ${Object.keys(content)[0]} to be rejected`).toBe(false);
    }
  });

  // The verdict is computed and the raw fact is not, so a node whose two disagree is one the
  // classifier got wrong. It fails the parse instead of reaching the site.
  it('refuse a node whose raw fact contradicts the verdict beside it', () => {
    const url = 'https://gitlab.example.com/x';
    expect(networkGraphEpicSchema.safeParse({ ...aPublicEpicNode(url), confidential: true }).success).toBe(false);
    expect(networkGraphIssueSchema.safeParse({ ...aPublicIssueNode(url), confidential: true }).success).toBe(false);
    expect(networkGraphMRSchema.safeParse({ ...aPublicMRNode(url), projectVisibility: 'private' }).success).toBe(false);
  });
});

describe('NetworkGraphETLProcessor.validate', () => {
  it('coerces a webUrl that is not an http(s) URL to an empty string on all three node types', () => {
    const graph = publish('javascript:void(alert(origin))');

    expect(graph.epics[0]).toMatchObject({ isPrivate: false, webUrl: '' });
    expect(graph.issues[0]).toMatchObject({ isPrivate: false, webUrl: '' });
    expect(graph.mergeRequests[0]).toMatchObject({ isPrivate: false, webUrl: '' });
    expect(collectStrings(graph)).not.toContain('javascript:void(alert(origin))');
  });

  it('leaves an ordinary webUrl untouched', () => {
    const url = 'https://gitlab.example.com/open-group/open-project/-/issues/1';
    const graph = publish(url);

    expect(graph.epics[0]).toMatchObject({ webUrl: url });
    expect(graph.issues[0]).toMatchObject({ webUrl: url });
    expect(graph.mergeRequests[0]).toMatchObject({ webUrl: url });
  });
});

/** The two issues the open merge request relates to, put under one epic, which is the shape the walk is about. */
const underOneEpic = (world: World): World => ({
  ...world,
  issues: world.issues.map((issue) =>
    issue.gid === world.openIssue.gid || issue.gid === world.foreignIssue.gid ? { ...issue, epic: world.epic } : issue,
  ),
});

/** The same, with enough other issues under that epic that its first page is not the whole of it. */
const overOnePage = (world: World): World => {
  const filler = Array.from({ length: PAGE_SIZE }, (_, index) => ({
    ...world.openIssue,
    gid: `gid://gitlab/Issue/${8000 + index}`,
    iid: String(8000 + index),
    epic: world.epic,
  }));

  return { ...underOneEpic(world), issues: [...underOneEpic(world).issues, ...filler] };
};

/**
 * The reader's own merge request, named by an issue its own related-issues list does not carry.
 * Which is the ordinary shape of it: the two lists are drawn from opposite ends of the same
 * relation, and only one of them is what the graph reads a merge request off disk with.
 */
const reachedThroughAnIssue = (world: World): World => ({
  ...world,
  mergeRequests: world.mergeRequests.map((mergeRequest) =>
    mergeRequest.gid === world.openMergeRequest.gid ? { ...mergeRequest, relatedIssues: [] } : mergeRequest,
  ),
  issues: world.issues.map((issue) =>
    issue.gid === world.openIssue.gid ? { ...issue, relatedMergeRequests: [world.openMergeRequest.gid] } : issue,
  ),
});

/**
 * Every issue of the open project pointing at the next, which the landmark world's own volumes do
 * not produce: it is built at one account's measured rate of links per issue, and at three issues
 * that rate rounds to none. The kind each link comes back as is the double's own, and past a
 * hundred of them the run includes the ones the graph must not draw.
 */
const linkedInAChain = (world: World): World => {
  const chain = world.issues.filter((issue) => issue.project.fullPath === world.openProject.fullPath);

  return {
    ...world,
    issues: world.issues.map((issue) => {
      const at = chain.indexOf(issue);
      return at === -1 ? issue : { ...issue, links: [chain[(at + 1) % chain.length].gid] };
    }),
  };
};

/**
 * And one issue holding more links than the connection is bounded at. The route this replaces
 * takes no page, so this is the one shape where the two can answer differently — which makes it
 * the one shape the run has to say something about rather than quietly draw short.
 */
const linkedPastTheBound = (world: World): World => {
  const openIssue = world.issues.find((issue) => issue.gid === world.openIssue.gid) as World['openIssue'];
  const links = world.issues.filter((issue) => issue.gid !== openIssue.gid).map((issue) => issue.gid);

  return {
    ...world,
    issues: world.issues.map((issue) => (issue.gid === openIssue.gid ? { ...issue, links } : issue)),
  };
};

/**
 * A page of issues in the open project that the reader has no part in, all under the epic it does.
 * The graph reaches them by walking out from an issue it does have a part in, and the merge request
 * walk is what puts them in it — which `overOnePage` cannot state, because its filler is the
 * reader's own and the issue file it publishes puts every one of them in the graph first.
 */
const reachedByTheEpicWalk = (world: World): World => {
  const under = underOneEpic(world);
  const filler = Array.from({ length: PAGE_SIZE }, (_, index) => ({
    ...world.openIssue,
    gid: `gid://gitlab/Issue/${8000 + index}`,
    iid: String(8000 + index),
    variant: 'Related' as const,
    epic: world.epic,
  }));

  return { ...under, issues: [...under.issues, ...filler] };
};

/**
 * One issue naming more merge requests than a page of the batch can carry. The volumes the
 * landmark world is built at cannot produce it — the most related merge requests one issue carried
 * in the recording is twenty — and it is the one shape where the page riding along on the batch is
 * not the whole of what an issue names.
 */
const relatedPastAPage = (world: World): World => {
  const filler = Array.from({ length: PAGE_SIZE + 20 }, (_, index) => ({
    ...world.openMergeRequest,
    gid: `gid://gitlab/MergeRequest/${9000 + index}`,
    iid: String(9000 + index),
    // Reached from the issue's end alone, which is the end the page is on: a merge request that
    // also named the issue back would draw the same edge off the list the run already holds.
    relatedIssues: [],
  }));

  return {
    ...world,
    mergeRequests: [...world.mergeRequests, ...filler],
    issues: world.issues.map((issue) =>
      issue.gid === world.openIssue.gid
        ? { ...issue, relatedMergeRequests: filler.map((mergeRequest) => mergeRequest.gid) }
        : issue,
    ),
  };
};

/**
 * The double, answering as a project the token may not read does, or as a project that answers
 * without the issue it was asked about — the root nulled one level down, which is what a token
 * that may not read one issue of a project it can read comes back as, and which nothing throws
 * over.
 */
const answeringWithout = (
  transport: GitLabTransport,
  withheld: { project?: string; issue?: string },
): GitLabTransport => ({
  ...transport,
  gql: async <T>(document: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> => {
    const answer = await transport.gql<T>(document, variables, signal);
    if (document !== issueToMRsQuery) {
      return answer;
    }
    if (variables.fullPath === withheld.project) {
      return { project: null } as T;
    }
    if ((answer as IssueToMRsResponse).project?.issue?.id === withheld.issue) {
      return { project: { issue: null } } as T;
    }

    return answer;
  },
});

const cleaning: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(cleaning.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

/**
 * The whole pipeline, because the graph reads what four processors before it wrote: its epic walk
 * starts at the issues a published merge request relates to, and nothing smaller puts one there.
 */
const runOver = async (
  world: World,
  options: DoubleOptions = {},
  wrap: (transport: GitLabTransport) => GitLabTransport = (transport) => transport,
) => {
  const outputPath = await mkdtemp(join(tmpdir(), 'rebased-graph-'));
  cleaning.push(outputPath);
  const printed: string[] = [];
  const capture = (line: string) => {
    printed.push(line);
  };
  vi.spyOn(console, 'log').mockImplementation(capture);
  vi.spyOn(console, 'error').mockImplementation(capture);

  const { transport, documents, urls } = askedFor(wrap(gitlabDouble(options, world)));
  const config = testConfig({
    outputPath,
    instanceUrl: world.instanceUrl,
    username: world.username,
    year: world.year,
  });
  const logger = new Logger();

  await new GitLabETL(new GitLabApiClient(config.token, config.instanceUrl, logger, transport), logger, config).run();

  const graph = JSON.parse(await readFile(join(outputPath, 'network_graph.json'), 'utf8')) as z.infer<
    typeof gitLabNetworkSchema
  >;
  return { documents, urls, graph, printed };
};

describe('the issues a merge request is drawn an edge to', () => {
  /**
   * Every issue reaches this at once, and the merge request it names is already in the map by the
   * time it gets there. Dropping the id rather than adding it left the edge list of a merge
   * request reached twice holding whichever answer landed first.
   */
  it('include one that reached it, on a merge request the graph already held', async () => {
    const { graph } = await runOver(reachedThroughAnIssue(WORLD));

    const reached = graph.mergeRequests.find((candidate) => candidate.id === WORLD.openMergeRequest.gid);
    expect(reached?.issueIds).toEqual([WORLD.openIssue.gid]);
  });
});

/**
 * Every issue in the graph used to cost one request here, for one field of a record the run
 * already held on disk. Both halves are asserted: that the batched route costs far less, and that
 * it draws exactly the edges the route it replaces drew.
 */
describe('the issue-to-issue edges', () => {
  const linksAsked = (documents: string[], urls: string[]) => ({
    batches: documents.filter((document) => document === linkedWorkItemsQuery).length,
    perIssue: urls.filter((url) => url.endsWith('/links')).length,
  });

  const linksIn = (graph: z.infer<typeof gitLabNetworkSchema>) =>
    new Map(graph.issues.map((issue) => [issue.id, 'linkedIssueIds' in issue ? issue.linkedIssueIds : undefined]));

  it('cost one request for a project\u2019s issues, where a legacy token can ask that way', async () => {
    const { documents, urls, graph } = await runOver(linkedInAChain(overOnePage(WORLD)));

    const { batches, perIssue } = linksAsked(documents, urls);
    expect(perIssue).toBe(0);
    // Over a page of issues in the one project, so the batch that carries them is itself batched.
    expect(batches).toBeGreaterThan(1);
    expect(batches).toBeLessThan(graph.issues.length / 10);
  });

  it('cost one request per issue for a fine-grained token, which the batched route answers null for', async () => {
    const { documents, urls, graph } = await runOver(linkedInAChain(overOnePage(WORLD)), { granularToken: true });

    const { batches, perIssue } = linksAsked(documents, urls);
    expect(batches).toBe(0);
    expect(perIssue).toBe(graph.issues.length);
  });

  /**
   * Nothing in the processor reads the `pageInfo` on either connection, and nothing should: the
   * client records every bounded connection that came back over its bound, off the shape of the
   * answer. Asserted here rather than left to that comment, because this is the one connection in
   * the graph whose bound the route it replaces does not have.
   */
  it('say so in the log when one issue holds more links than the bound', async () => {
    const world = linkedPastTheBound(overOnePage(WORLD));
    expect(world.issues.filter((issue) => issue.links.length > PAGE_SIZE)).toHaveLength(1);

    const { printed } = await runOver(world);

    expect(printed.find((line) => line.includes('linkedWorkItems'))).toContain('Read one page and no more of');
  });

  /**
   * The comparison the capability rests on. A connection and a REST route are two descriptions of
   * one relation, and the filter that drops a blocking link or a link to an epic reads a different
   * spelling of the type on each — so a route that answered the same count could still draw a
   * different graph.
   */
  it('are the same edges whichever route the run was able to read them on', async () => {
    const world = linkedInAChain(overOnePage(WORLD));
    const [batched, perIssue] = await Promise.all([runOver(world), runOver(world, { granularToken: true })]);

    const fromBatch = linksIn(batched.graph);
    const fromRoute = linksIn(perIssue.graph);
    const shared = [...fromBatch.keys()].filter((id) => fromRoute.has(id));

    expect(shared.length).toBeGreaterThan(0);
    expect(shared.filter((id) => (fromBatch.get(id) ?? []).length > 0).length).toBeGreaterThan(0);
    for (const id of shared) {
      expect(fromBatch.get(id), `linked issues of ${id}`).toEqual(fromRoute.get(id));
    }
  });
});

/**
 * The other query this processor used to send once per issue, for the merge requests of a record
 * whose project the run already knew. Both halves are asserted: that the batched route costs far
 * less, and that it draws every edge the route it replaces drew.
 */
/**
 * What the instance does with the field this walk is made of, stated where a change to the walk
 * will meet it. `Issue.relatedMergeRequests` is resolved once per document however the document
 * asks: GitLab answers the first call and refuses the rest, so a request about a hundred issues
 * comes back as one answer and ninety-nine errors.
 *
 * Checked against `gitlab.com/api/graphql` on 2026-09-15, which is the only place it can be
 * checked — it is a resolver's limit and appears nowhere in the schema.
 */
describe('the double, standing where the instance does', () => {
  const relatedMergeRequestsFor = (iids: string[]) =>
    gitlabDouble({}, WORLD).gql(
      issueToMRsQuery,
      { fullPath: WORLD.openProject.fullPath, iids, iid: iids[0] },
      AbortSignal.timeout(1_000),
    );

  it('answers for one issue at a time', async () => {
    await expect(relatedMergeRequestsFor([WORLD.openIssue.iid])).resolves.toBeDefined();
  });

  it('refuses a document asking after the merge requests of more than one', async () => {
    await expect(relatedMergeRequestsFor([WORLD.openIssue.iid, WORLD.closedIssue.iid])).rejects.toThrow(
      /only for 1 Issue/,
    );
  });
});

describe('the merge requests an issue is drawn an edge to', () => {
  const mrsAsked = (documents: string[]) => documents.filter((document) => document === issueToMRsQuery).length;

  /**
   * One per issue, and the field's own limit is the reason: it is resolved once per document, so
   * the hundred-iid page the two queries either side of this one are asked by is refused (#161).
   * Counted exactly, because the shape this went wrong as before asked for three.
   */
  it('cost one request per issue, which is what the field allows', async () => {
    const { documents, graph } = await runOver(reachedByTheEpicWalk(WORLD));

    // A hundred and one issues in the open project, and the one the graph reached in the project
    // its foreign issue sits in.
    expect(graph.issues.length).toBeGreaterThan(PAGE_SIZE);
    expect(mrsAsked(documents)).toBe(graph.issues.length);
  });

  /**
   * The walk, which the request per issue does not make unnecessary: a page of merge requests rides
   * along on the issue's own request, and an issue naming more than a page is asked again. Told
   * from the requests themselves — the continuation is the same document, so it is one more of
   * them than a world where nothing overflows spends.
   */
  it('are walked on for the issue one page could not carry them all of, and only for it', async () => {
    const world = relatedPastAPage(WORLD);
    const named = world.issues.find((issue) => issue.gid === WORLD.openIssue.gid)?.relatedMergeRequests ?? [];
    expect(named).toHaveLength(PAGE_SIZE + 20);

    const [fitting, overflowing] = await Promise.all([runOver(WORLD), runOver(world)]);

    expect(mrsAsked(overflowing.documents)).toBe(mrsAsked(fitting.documents) + 1);
    const drawn = overflowing.graph.mergeRequests
      .filter((mr) => mr.issueIds.includes(WORLD.openIssue.gid))
      .map((mr) => mr.id);
    expect(named.filter((gid) => !drawn.includes(gid))).toEqual([]);
  });

  /**
   * Both shapes of refusal, each costing its own record and nothing else: the project is nulled, or
   * the project answers with no issue.
   */
  it('are drawn for every issue but the one the project answered with nothing for', async () => {
    const world = reachedByTheEpicWalk(WORLD);
    const withheld = world.issues[world.issues.length - 1].gid;
    const [complete, short] = await Promise.all([
      runOver(world),
      runOver(world, {}, (transport) => answeringWithout(transport, { issue: withheld })),
    ]);

    expect(complete.graph.issues.map((issue) => issue.id)).toContain(withheld);
    expect(short.graph.issues.map((issue) => issue.id)).not.toContain(withheld);
    expect(short.graph.issues).toHaveLength(complete.graph.issues.length - 1);
  });

  it('are lost for the issues of a project that answers with no project at all, and for nothing else', async () => {
    const world = reachedByTheEpicWalk(WORLD);
    const [complete, short] = await Promise.all([
      runOver(world),
      runOver(world, {}, (transport) => answeringWithout(transport, { project: WORLD.openProject.fullPath })),
    ]);

    // The page of the open project's issues the epic walk reached, and nothing any other held.
    expect(complete.graph.issues.length - short.graph.issues.length).toBe(PAGE_SIZE);
    expect(short.graph.issues.map((issue) => issue.id)).toContain(WORLD.foreignIssue.gid);
  });
});

describe('the epic hierarchy the graph walks out to', () => {
  it('is asked for once, however many issues under it the graph walks', async () => {
    const { documents } = await runOver(underOneEpic(WORLD));

    expect(documents.filter((document) => document === epicHierarchyQuery)).toHaveLength(1);
  });

  /**
   * An epic holds as many issues as somebody puts under it, and the hierarchy query can only ever
   * carry the first page of them — it holds the epic and every ancestor, and one document has one
   * cursor. Before the walk, every issue past the hundredth was simply not in the graph.
   */
  it('walks on for the issues under an epic that one page could not carry', async () => {
    const world = overOnePage(WORLD);
    const { documents, graph } = await runOver(world);

    expect(documents.filter((document) => document === epicIssuesQuery)).toHaveLength(1);
    expect(graph.issues.length).toBeGreaterThan(PAGE_SIZE);
  });

  it('asks for none of them where the first page was the whole of it', async () => {
    const { documents } = await runOver(underOneEpic(WORLD));

    expect(documents.filter((document) => document === epicIssuesQuery)).toHaveLength(0);
  });
});
