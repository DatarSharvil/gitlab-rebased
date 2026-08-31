import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import {
  networkGraphIssueSchema,
  privateNetWorkGraphMRSchema,
  privateNetworkGraphEpicSchema,
  privateNetworkGraphIssueSchema,
} from '../../shared/GitLabNetworkSchema';
import { isIssuePrivate } from '../issues/issue_etl';
import { collectStrings, permissiveDependencies } from '../testing/etl_harness';
import { gitLabNetworkSchema, NetworkGraphETLProcessor } from './network_graph_etl';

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
  projectGroupId: null,
});

const aPrivateEpicNode = () => ({
  id: 'gid://gitlab/Epic/100',
  isPrivate: true as const,
  isDirectlyRelatedToUser: true,
  groupId: 'gid://gitlab/Group/1',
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
  projectGroupId: null,
});

describe('private network graph nodes', () => {
  it('accept the shape the processor builds', () => {
    expect(privateNetworkGraphIssueSchema.safeParse(aPrivateIssueNode()).success).toBe(true);
    expect(privateNetworkGraphEpicSchema.safeParse(aPrivateEpicNode()).success).toBe(true);
    expect(privateNetWorkGraphMRSchema.safeParse(aPrivateMRNode()).success).toBe(true);
  });

  it('reject an issue node carrying a title, URL, project path or linked issue ids', () => {
    for (const content of [
      { title: 'A confidential issue title' },
      { webUrl: 'https://gitlab.example.com/closed-group/closed-project/-/issues/1' },
      { projectFullPath: 'closed-group/closed-project' },
      { projectName: 'Closed Project' },
      { linkedIssueIds: ['gid://gitlab/Issue/101'] },
      { linkedIssueIds: [] },
    ]) {
      const result = privateNetworkGraphIssueSchema.safeParse({ ...aPrivateIssueNode(), ...content });
      expect(result.success, `expected ${Object.keys(content)[0]} to be rejected`).toBe(false);
    }
  });

  it('reject an epic node carrying a title, URL or group path', () => {
    for (const content of [
      { title: 'A confidential epic title' },
      { webUrl: 'https://gitlab.example.com/groups/closed-group/-/epics/1' },
      { groupFullPath: 'closed-group' },
    ]) {
      const result = privateNetworkGraphEpicSchema.safeParse({ ...aPrivateEpicNode(), ...content });
      expect(result.success, `expected ${Object.keys(content)[0]} to be rejected`).toBe(false);
    }
  });

  it('reject a merge request node carrying a title, URL, project path or username', () => {
    for (const content of [
      { title: 'A restricted merge request title' },
      { webUrl: 'https://gitlab.example.com/closed-group/closed-project/-/merge_requests/1' },
      { projectFullPath: 'closed-group/closed-project' },
      { authorUsername: 'a-colleague' },
      { reviewerUsernames: ['a-colleague'] },
    ]) {
      const result = privateNetWorkGraphMRSchema.safeParse({ ...aPrivateMRNode(), ...content });
      expect(result.success, `expected ${Object.keys(content)[0]} to be rejected`).toBe(false);
    }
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

describe('isIssuePrivate', () => {
  it('marks a confidential issue private even in a fully public project', async () => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();

    const verdict = await isIssuePrivate(
      { projectPath: 'open-group/open-project', groupPath: 'open-group', confidential: true },
      projectInfoClient,
      groupInfoClient,
    );

    expect(verdict.isPrivate).toBe(true);
    expect(verdict.reason).toBe('Issue is confidential');
  });

  it('fails closed when there is no project to check', async () => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();

    const verdict = await isIssuePrivate(
      { projectPath: null, groupPath: null, confidential: false },
      projectInfoClient,
      groupInfoClient,
    );

    expect(verdict.isPrivate).toBe(true);
  });
});

const aPublicIssueNode = (webUrl: string) => ({
  ...aPrivateIssueNode(),
  isPrivate: false as const,
  iid: '1',
  title: 'An ordinary issue title',
  webUrl,
  projectFullPath: 'open-group/open-project',
  projectName: 'Open Project',
  linkedIssueIds: ['gid://gitlab/Issue/101'],
});

const aPublicEpicNode = (webUrl: string) => ({
  ...aPrivateEpicNode(),
  isPrivate: false as const,
  iid: '1',
  title: 'An ordinary epic title',
  webUrl,
  groupFullPath: 'open-group',
});

const aPublicMRNode = (webUrl: string) => ({
  ...aPrivateMRNode(),
  isPrivate: false as const,
  title: 'An ordinary merge request title',
  webUrl,
  projectFullPath: 'open-group/open-project',
  projectName: 'Open Project',
  authorUsername: 'author',
  reviewerUsernames: [],
});

// What `process()` runs after transform. The graph's three node types share one URL schema, so all
// three reach `load()` through this one call.
const publish = (webUrl: string) =>
  new TestableNetworkGraphETLProcessor({ ...permissiveDependencies(), saveToDisk: false }).runValidate({
    epics: [aPublicEpicNode(webUrl)],
    issues: [aPublicIssueNode(webUrl)],
    mergeRequests: [aPublicMRNode(webUrl)],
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
