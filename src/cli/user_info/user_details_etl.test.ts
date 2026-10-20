import { describe, expect, it } from 'vitest';
import { collectStrings } from '../testing/collect_strings';
import { permissiveDependencies } from '../testing/etl_harness';
import { UserDetailsETLProcessor } from './user_details_etl';
import type { Profile } from './user_details_fetch';

class TestableUserDetailsETLProcessor extends UserDetailsETLProcessor {
  runTransform(nodes: Profile[]) {
    return this.transform(nodes);
  }
}

const aUser = (overrides: Partial<Profile> = {}): Profile => ({
  username: 'collaborator',
  bio: null,
  avatarUrl: '/uploads/-/system/user/avatar/2731/avatar.png',
  createdAt: '2020-06-02T11:04:00Z',
  groupCount: 3,
  jobTitle: null,
  organization: null,
  ...overrides,
});

const processorFor = (nodes: Profile[]) =>
  new TestableUserDetailsETLProcessor(permissiveDependencies()).runTransform(nodes);

describe('UserDetailsETLProcessor', () => {
  it('resolves an avatar the instance serves against the instance', async () => {
    const { users } = await processorFor([aUser()]);

    expect(users[0]?.avatarUrl).toBe('https://gitlab.example.com/uploads/-/system/user/avatar/2731/avatar.png');
  });

  it.each([
    ['gravatar', 'https://secure.gravatar.com/avatar/2b2045861e8f3755438f420bda935dd0e35e77d2a?s=80&d=identicon'],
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
});
