import { describe, expect, it, vi } from 'vitest';
import type { GitLabTransport } from '../client';
import { type ETLDependencies, permissiveDependencies } from '../testing/etl_harness';
import { GroupETLProcessor } from './group_etl';
import type { GroupInfoArgs } from './group_info';
import { GroupInfo } from './group_info';

const aGroup = (over: Partial<GroupInfoArgs>): GroupInfo =>
  new GroupInfo({
    id: 'gid://gitlab/Group/1',
    fullPath: 'a-group',
    visibility: 'public',
    parentId: null,
    ipRestricted: false,
    shareWithGroupLock: false,
    ...over,
  });

/** The memberships the run walks, which is the only thing the processor asks the API itself. */
const belongingTo = (...fullPaths: string[]): GitLabTransport => ({
  gql: <T>() =>
    Promise.resolve({
      user: {
        groupMemberships: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: fullPaths.map((fullPath, index) => ({
            id: `gid://gitlab/GroupMember/${index}`,
            group: { id: `gid://gitlab/Group/${index}`, fullPath, visibility: 'public' },
          })),
        },
      },
    } as T),
  rest: () => Promise.reject(new Error('no REST call expected')),
});

/** The client answers by path for a membership and by id for a parent, which is the walk's two ends. */
const answering = (groups: Record<string, GroupInfo>, dependencies: ETLDependencies): void => {
  const byPath = new Map(Object.values(groups).map((group) => [group.fullPath, group]));
  const byId = new Map(Object.values(groups).map((group) => [group.groupId, group]));

  vi.spyOn(dependencies.groupInfoClient, 'getGroupInfoByFullPath').mockImplementation((fullPath) =>
    Promise.resolve(byPath.get(String(fullPath))),
  );
  vi.spyOn(dependencies.groupInfoClient, 'getGroupInfoByGroupId').mockImplementation((groupId) =>
    Promise.resolve(byId.get(String(groupId))),
  );
};

const gathering = async (groups: Record<string, GroupInfo>, ...belongs: string[]) => {
  const dependencies = permissiveDependencies({}, belongingTo(...belongs));

  answering(groups, dependencies);
  const gathered = await new GroupETLProcessor(dependencies).process();

  return { gathered, sink: dependencies.sink };
};

describe('the groups a run gathers', () => {
  it('reads an internal group as private, there being no third bucket a report can put one in', async () => {
    const { gathered } = await gathering(
      { one: aGroup({ fullPath: 'an-internal-group', visibility: 'internal' }) },
      'an-internal-group',
    );

    expect(gathered.groups).toEqual([
      { id: 'gid://gitlab/Group/1', fullPath: 'an-internal-group', visibility: 'private' },
    ]);
  });

  it.each([
    ['public', 'public'],
    ['private', 'private'],
  ] as const)('reads a %s group as %s', async (asked, published) => {
    const { gathered } = await gathering({ one: aGroup({ fullPath: 'a-group', visibility: asked }) }, 'a-group');

    expect(gathered.groups[0]?.visibility).toBe(published);
  });

  it('walks up to every ancestor, an epic being readable only where its whole line is', async () => {
    const { gathered } = await gathering(
      {
        child: aGroup({
          id: 'gid://gitlab/Group/3',
          fullPath: 'top/middle/child',
          parentId: 'gid://gitlab/Group/2',
        }),
        middle: aGroup({
          id: 'gid://gitlab/Group/2',
          fullPath: 'top/middle',
          visibility: 'internal',
          parentId: 'gid://gitlab/Group/1',
        }),
        top: aGroup({ id: 'gid://gitlab/Group/1', fullPath: 'top', visibility: 'private' }),
      },
      'top/middle/child',
    );

    expect(gathered.groups.map(({ fullPath }) => fullPath)).toEqual(['top/middle/child', 'top/middle', 'top']);
    expect(gathered.groups.map(({ visibility }) => visibility)).toEqual(['public', 'private', 'private']);
  });

  it('names a group once, however many memberships and lines reach it', async () => {
    const { gathered } = await gathering(
      {
        one: aGroup({ id: 'gid://gitlab/Group/2', fullPath: 'top/one', parentId: 'gid://gitlab/Group/1' }),
        another: aGroup({ id: 'gid://gitlab/Group/3', fullPath: 'top/another', parentId: 'gid://gitlab/Group/1' }),
        top: aGroup({ id: 'gid://gitlab/Group/1', fullPath: 'top' }),
      },
      'top/one',
      'top/another',
      'top/one',
    );

    expect(gathered.groups.map(({ fullPath }) => fullPath).sort()).toEqual(['top', 'top/another', 'top/one']);
  });

  it('leaves out a membership the instance answers nothing for, rather than a group with no visibility', async () => {
    const { gathered } = await gathering({ one: aGroup({ fullPath: 'a-group' }) }, 'a-group', 'a-group-it-cannot-read');

    expect(gathered.groups.map(({ fullPath }) => fullPath)).toEqual(['a-group']);
  });

  it('is published to no sink, the epics processor being the only thing that reads it', async () => {
    const { sink } = await gathering({ one: aGroup({ fullPath: 'a-group' }) }, 'a-group');

    expect(() => sink.report()).toThrow('The run wrote no');
  });
});
