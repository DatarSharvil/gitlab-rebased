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
import { asyncLocalScope } from '../async_scope';
import { GitLabApiClient, type GitLabTransport } from '../client';
import { GitLabETL } from '../run/etl';
import { ConsoleLogger } from '../run/logger';
import { toDirectory } from '../run/sink';
import { askedFor } from '../testing/asked_for';
import { collectStrings } from '../testing/collect_strings';
import { PAGE_SIZE } from '../testing/connections';
import { permissiveDependencies, testConfig } from '../testing/etl_harness';
import { type DoubleOptions, gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type World, type WorldEpic } from '../testing/world';
import { gitLabNetworkSchema, NetworkGraphETLProcessor } from './network_graph_etl';
import { epicHierarchyQuery, epicIssuesQuery } from './queries/epic_hierarchy';
import { type IssueToMRsResponse, issueToMRsQuery } from './queries/issue_to_mrs';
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
    // A declaration alone emits nothing, so the mutation that matters writes the value too.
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

// The three node types share one URL schema, so all three reach `load()` through this one call.
const publish = (webUrl: string) =>
  new TestableNetworkGraphETLProcessor(permissiveDependencies()).runValidate({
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

/** The two lists are opposite ends of one relation, and only one is how the graph takes a merge request off the run. */
const reachedThroughAnIssue = (world: World): World => ({
  ...world,
  mergeRequests: world.mergeRequests.map((mergeRequest) =>
    mergeRequest.gid === world.openMergeRequest.gid ? { ...mergeRequest, relatedIssues: [] } : mergeRequest,
  ),
  issues: world.issues.map((issue) =>
    issue.gid === world.openIssue.gid ? { ...issue, relatedMergeRequests: [world.openMergeRequest.gid] } : issue,
  ),
});

/** The world's measured link rate rounds to none at three issues, so the chain is built rather than recorded. */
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

/** The REST route takes no page, so this is the one shape where the two routes can answer differently. */
const linkedPastTheBound = (world: World): World => {
  const openIssue = world.issues.find((issue) => issue.gid === world.openIssue.gid) as World['openIssue'];
  const links = world.issues.filter((issue) => issue.gid !== openIssue.gid).map((issue) => issue.gid);

  return {
    ...world,
    issues: world.issues.map((issue) => (issue.gid === openIssue.gid ? { ...issue, links } : issue)),
  };
};

/** Unlike `overOnePage`, the filler is not the reader's own, so only the epic walk puts it in the graph. */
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

/** The recording's most related merge requests on one issue is twenty, so the overflow is built, not recorded. */
const relatedPastAPage = (world: World): World => {
  const filler = Array.from({ length: PAGE_SIZE + 20 }, (_, index) => ({
    ...world.openMergeRequest,
    gid: `gid://gitlab/MergeRequest/${9000 + index}`,
    iid: String(9000 + index),
    // From the issue's end alone: a merge request naming it back would draw the same edge off the list already held.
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

/** The root nulled one level down is what a token that may not read one issue of a readable project answers. */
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

/** The whole pipeline: the graph's epic walk starts at the issues a published merge request relates to. */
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
    instanceUrl: world.instanceUrl,
    username: world.username,
    year: world.year,
  });
  const logger = new ConsoleLogger();

  await new GitLabETL(
    new GitLabApiClient(config.token, config.instanceUrl, logger, transport),
    logger,
    config,
    toDirectory(outputPath),
    asyncLocalScope(),
  ).run();

  const graph = JSON.parse(await readFile(join(outputPath, 'network_graph.json'), 'utf8')) as z.infer<
    typeof gitLabNetworkSchema
  >;
  return { documents, urls, graph, printed };
};

describe('the issues a merge request is drawn an edge to', () => {
  /** Every issue reaches this at once, and the merge request it names is already in the map. */
  it('include one that reached it, on a merge request the graph already held', async () => {
    const { graph } = await runOver(reachedThroughAnIssue(WORLD));

    const reached = graph.mergeRequests.find((candidate) => candidate.id === WORLD.openMergeRequest.gid);
    expect(reached?.issueIds).toEqual([WORLD.openIssue.gid]);
  });
});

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

  /** Nothing reads the `pageInfo`, and nothing should: the client records an overflowed bound off the shape. */
  it('say so in the log when one issue holds more links than the bound', async () => {
    const world = linkedPastTheBound(overOnePage(WORLD));
    expect(world.issues.filter((issue) => issue.links.length > PAGE_SIZE)).toHaveLength(1);

    const { printed } = await runOver(world);

    expect(printed.find((line) => line.includes('linkedWorkItems'))).toContain('Read one page and no more of');
  });

  /** The filter reads a different type spelling on each route, so the same count could draw a different graph. */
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

/** `Issue.relatedMergeRequests` resolves once per document (gitlab.com, 2026-09-15). */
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

  /** Counted exactly, because the shape this went wrong as asked for three. */
  it('cost one request per issue, which is what the field allows', async () => {
    const { documents, graph } = await runOver(reachedByTheEpicWalk(WORLD));

    // A hundred and one issues in the open project, plus the one in the foreign issue's project.
    expect(graph.issues.length).toBeGreaterThan(PAGE_SIZE);
    expect(mrsAsked(documents)).toBe(graph.issues.length);
  });

  /** The continuation is the same document, so the walk is one more request than a world where nothing overflows. */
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

/** Three levels in one group, the leaf holding the open issue and the root the subject's own epic. */
const inAHierarchy = (world: World) => {
  const root = world.epic;
  const middle: WorldEpic = { ...root, gid: 'gid://gitlab/Epic/901', iid: '91', author: 'someone-else', parent: root };
  const leaf: WorldEpic = { ...root, gid: 'gid://gitlab/Epic/902', iid: '92', author: 'someone-else', parent: middle };
  const hierarchy: World = {
    ...world,
    epics: [...world.epics, middle, leaf],
    issues: world.issues.map((issue) => (issue.gid === world.openIssue.gid ? { ...issue, epic: leaf } : issue)),
  };

  return { hierarchy, root, middle, leaf };
};

const parentsIn = (graph: { epics: readonly { id: string; parentId?: string }[] }) =>
  Object.fromEntries(graph.epics.map(({ id, parentId }) => [id, parentId]));

describe('the epic hierarchy the graph walks out to', () => {
  it('draws each epic under its own parent, GitLab listing ancestors from the root down', async () => {
    const { hierarchy, root, middle, leaf } = inAHierarchy(WORLD);

    const { graph } = await runOver(hierarchy);

    expect(parentsIn(graph)).toMatchObject({ [leaf.gid]: middle.gid, [middle.gid]: root.gid, [root.gid]: undefined });
  });

  it('draws the same parents whichever epic under the root the walk reached first', async () => {
    const { hierarchy, root, middle, leaf } = inAHierarchy(WORLD);
    const both: World = {
      ...hierarchy,
      issues: hierarchy.issues.map((issue) =>
        issue.gid === WORLD.foreignIssue.gid ? { ...issue, epic: middle } : issue,
      ),
    };

    const { graph } = await runOver(both);

    expect(parentsIn(graph)).toMatchObject({ [leaf.gid]: middle.gid, [middle.gid]: root.gid, [root.gid]: undefined });
  });

  it('draws an epic the subject authored under its own parent, not its root', async () => {
    const { hierarchy, middle, leaf } = inAHierarchy(WORLD);
    const authored: World = {
      ...hierarchy,
      epics: hierarchy.epics.map((epic) => (epic.gid === leaf.gid ? { ...epic, author: WORLD.username } : epic)),
      issues: WORLD.issues,
    };

    const { graph } = await runOver(authored);

    expect(parentsIn(graph)[leaf.gid]).toBe(middle.gid);
  });

  it('is asked for once, however many issues under it the graph walks', async () => {
    const { documents } = await runOver(underOneEpic(WORLD));

    expect(documents.filter((document) => document === epicHierarchyQuery)).toHaveLength(1);
  });

  /** The hierarchy query holds the epic and every ancestor, and one document has one cursor. */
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
