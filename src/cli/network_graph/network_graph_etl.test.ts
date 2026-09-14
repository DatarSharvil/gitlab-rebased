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
import { GitLabApiClient } from '../client';
import { GitLabETL } from '../etl';
import { Logger } from '../logger';
import { askedFor } from '../testing/asked_for';
import { collectStrings } from '../testing/collect_strings';
import { PAGE_SIZE } from '../testing/connections';
import { permissiveDependencies, testConfig } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type World } from '../testing/world';
import { gitLabNetworkSchema, NetworkGraphETLProcessor } from './network_graph_etl';
import { query as epicHierarchyQuery, epicIssuesQuery } from './queries/epic_hierarchy';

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
 * The whole pipeline, because the graph reads what four processors before it wrote: its epic walk
 * starts at the issues a published merge request relates to, and nothing smaller puts one there.
 */
describe('the epic hierarchy the graph walks out to', () => {
  const cleaning: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(cleaning.splice(0).map((path) => rm(path, { recursive: true, force: true })));
  });

  /**
   * Every issue under an epic reaches this at once, so a guard written after the request it
   * guards has never been written by the time the next caller reads it.
   */
  const runOver = async (world: World) => {
    const outputPath = await mkdtemp(join(tmpdir(), 'rebased-graph-'));
    cleaning.push(outputPath);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { transport, documents } = askedFor(gitlabDouble({}, world));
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
    return { documents, graph };
  };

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
