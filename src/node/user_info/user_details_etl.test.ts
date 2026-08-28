import { describe, expect, it } from 'vitest';
import { collectStrings, permissiveDependencies } from '../testing/etl_harness';
import { UserDetailsETLProcessor, userDetailsOutputSchema } from './user_details_etl';
import type { UserDetailsResponse } from './user_details_fetch';

type UserNode = UserDetailsResponse['users']['nodes'][number];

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
  webPath: '/collaborator',
  jobTitle: null,
  organization: null,
  ...overrides,
});

const processorFor = (nodes: UserNode[]) => {
  const processor = new TestableUserDetailsETLProcessor(permissiveDependencies());
  return processor.runTransform(nodes);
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
      webPath: '/collaborator',
    });
  });

  it('survives an instance that serves no avatar at all, which two public instances do', async () => {
    const { users } = await processorFor([aUser({ avatarUrl: null })]);

    expect(users[0]?.avatarUrl).toBeNull();
    expect(userDetailsOutputSchema.safeParse({ users }).success).toBe(true);
  });
});
