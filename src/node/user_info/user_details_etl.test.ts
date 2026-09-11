import { describe, expect, it, vi } from 'vitest';
import { collectStrings } from '../testing/collect_strings';
import { type ETLDependencies, permissiveDependencies } from '../testing/etl_harness';
import { UserDetailsETLProcessor, userDetailsOutputSchema } from './user_details_etl';
import type { UserDetailsResponse } from './user_details_fetch';

type UserNode = UserDetailsResponse['users']['nodes'][number];
type StarredProject = UserNode['starredProjects']['nodes'][number];

class TestableUserDetailsETLProcessor extends UserDetailsETLProcessor {
  runTransform(nodes: UserNode[]) {
    return this.transform({ usernames: new Set(nodes.map((node) => node.username)), details: { users: { nodes } } });
  }
}

const aUser = (overrides: Partial<UserNode> = {}): UserNode => ({
  username: 'collaborator',
  bio: null,
  avatarUrl: '/uploads/-/system/user/avatar/2731/avatar.png',
  createdAt: '2020-06-02T11:04:00Z',
  starredProjects: { nodes: [] },
  groupCount: 3,
  jobTitle: null,
  organization: null,
  ...overrides,
});

const aStarredProject = (overrides: Partial<StarredProject> = {}): StarredProject => ({
  name: 'Open Project',
  fullPath: 'open-group/open-project',
  visibility: 'public',
  group: { id: 'gid://gitlab/Group/1', fullPath: 'open-group', visibility: 'public' },
  ...overrides,
});

const processorFor = (nodes: UserNode[], dependencies: ETLDependencies = permissiveDependencies()) => {
  const processor = new TestableUserDetailsETLProcessor(dependencies);
  return processor.runTransform(nodes);
};

/** The starred projects the transform kept for one user who stars exactly the given ones. */
const starredProjectsOf = async (nodes: StarredProject[], dependencies?: ETLDependencies) => {
  const { users } = await processorFor([aUser({ starredProjects: { nodes } })], dependencies);
  return users[0].starredProjects;
};

describe('UserDetailsETLProcessor', () => {
  it('resolves an avatar the instance serves against the instance', async () => {
    const { users } = await processorFor([aUser()]);

    expect(users[0]?.avatarUrl).toBe('https://gitlab.example.com/uploads/-/system/user/avatar/2731/avatar.png');
  });

  it.each([
    ['gravatar', 'https://secure.gravatar.com/avatar/2b2045861e8f3755438f420bda935dd0e35e77d2a?s=80&d=identicon'],
    ['libravatar', 'https://seccdn.libravatar.org/avatar/352640c402f5221fc7f0e4372926a324a75971c2?s=80&d=identicon'],
    ['a host holding the address in the clear', 'https://avatars.example.net/?email=someone%40example.com'],
  ])('publishes no trace of an avatar derived from an address — %s', async (_name, avatarUrl) => {
    const { users } = await processorFor([aUser({ avatarUrl })]);

    expect(users[0]?.avatarUrl).toBeNull();
    expect(collectStrings(users).join('\n')).not.toContain('2b2045861e8f3755438f420bda935dd0e35e77d2a');
    expect(collectStrings(users).join('\n')).not.toContain('352640c402f5221fc7f0e4372926a324a75971c2');
    expect(collectStrings(users).join('\n')).not.toContain('someone%40example.com');
  });

  it('keeps every other profile field a person entered themselves', async () => {
    const { users } = await processorFor([
      aUser({
        avatarUrl: 'https://secure.gravatar.com/avatar/2b2045861e8f3755438f420bda935dd0e35e77d2a',
        bio: 'Ordinary bio',
        jobTitle: 'Ordinary job title',
        organization: 'Ordinary organization',
      }),
    ]);

    expect(users[0]).toMatchObject({
      username: 'collaborator',
      bio: 'Ordinary bio',
      jobTitle: 'Ordinary job title',
      organization: 'Ordinary organization',
      createdAt: '2020-06-02T11:04:00Z',
      groupCount: 3,
    });
  });

  it('survives an instance that serves no avatar at all, which two public instances do', async () => {
    const { users } = await processorFor([aUser({ avatarUrl: null })]);

    expect(users[0]?.avatarUrl).toBeNull();
    expect(userDetailsOutputSchema.safeParse({ users }).success).toBe(true);
  });
});

// A collaborator's stars are somebody else's reading list, so each one is a record whose visibility
// the run has to settle before naming it. There is no private bucket for a star: one the run
// cannot publish is dropped, and the profile says nothing about it.
describe('a collaborator’s starred projects', () => {
  it('publishes the name and path of one whose project and group are both public', async () => {
    expect(await starredProjectsOf([aStarredProject()])).toEqual([
      { name: 'Open Project', fullPath: 'open-group/open-project' },
    ]);
  });

  it('publishes one in no group at all, which a personal namespace project is', async () => {
    expect(await starredProjectsOf([aStarredProject({ fullPath: 'someone/toy', group: null })])).toEqual([
      { name: 'Open Project', fullPath: 'someone/toy' },
    ]);
  });

  it('addresses its project and its group the way a project names them', async () => {
    const dependencies = permissiveDependencies();
    const askedTheProject = vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings');
    const askedTheGroup = vi.spyOn(dependencies.groupInfoClient, 'isGroupVisible');

    await starredProjectsOf([aStarredProject()], dependencies);

    expect(askedTheProject).toHaveBeenCalledWith('open-group/open-project', 'fullPath');
    expect(askedTheGroup).toHaveBeenCalledWith('open-group', 'fullPath');
  });

  // The verdict comes first and the raw facts narrow it, which is what every other record does.
  // A star settled here on a raw fact instead would be a second statement of the check order.
  it('asks for a verdict on a star its own raw facts already redact', async () => {
    const dependencies = permissiveDependencies();
    const askedTheProject = vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings');

    await starredProjectsOf([aStarredProject({ visibility: 'private' })], dependencies);

    expect(askedTheProject).toHaveBeenCalledWith('open-group/open-project', 'fullPath');
  });

  it('drops one whose project the run cannot prove public', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: false,
      issuesPublic: false,
      mrsPublic: false,
    });

    expect(await starredProjectsOf([aStarredProject()], dependencies)).toEqual([]);
  });

  it('drops one whose group the run cannot prove visible', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.groupInfoClient, 'isGroupVisible').mockResolvedValue({
      isVisible: false,
      reason: 'Group restricts access by IP range',
    });

    expect(await starredProjectsOf([aStarredProject()], dependencies)).toEqual([]);
  });

  // The verdict already fails closed on both; these narrow it to the raw facts, as every other
  // record does, so a classifier that answered wrongly withholds the star rather than naming it.
  it.each([
    ['the project is not public', { visibility: 'private' }],
    ['its group is not public', { group: { id: 'gid://gitlab/Group/1', fullPath: 'closed-group', visibility: 'private' } }], // prettier-ignore
  ])('drops one the raw facts say %s', async (_case, overrides) => {
    expect(await starredProjectsOf([aStarredProject(overrides)])).toEqual([]);
  });

  it('names nothing of a star it dropped', async () => {
    const { users } = await processorFor([
      aUser({
        starredProjects: {
          nodes: [aStarredProject({ name: 'Acquisition Q4', fullPath: 'closed-group/acquisition', visibility: 'private' })], // prettier-ignore
        },
      }),
    ]);

    expect(collectStrings(users).join('\n')).not.toContain('Acquisition Q4');
    expect(collectStrings(users).join('\n')).not.toContain('closed-group/acquisition');
  });
});
