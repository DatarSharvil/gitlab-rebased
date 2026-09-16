import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { collectStrings } from '../testing/collect_strings';
import { permissiveDependencies } from '../testing/etl_harness';
import { UserETLProcessor, type userInfoSchema } from './user_etl';
import type { GitLabUserDetails } from './user_fetch';

class TestableUserETLProcessor extends UserETLProcessor {
  runTransform(data: GitLabUserDetails) {
    return this.transform(data);
  }

  runValidate(data: z.infer<typeof userInfoSchema>) {
    return this.validate(data);
  }
}

const aUser = (overrides: Partial<GitLabUserDetails['user']> = {}): GitLabUserDetails => ({
  user: {
    id: 'gid://gitlab/User/42',
    username: 'test-user',
    name: 'Test User',
    avatarUrl: '/uploads/-/system/user/avatar/1/avatar.png',
    webUrl: 'https://gitlab.example.com/test-user',
    createdAt: '2020-06-02T11:04:00Z',
    bio: '',
    ...overrides,
  },
});

// Transform then validate, as `process()` does: a schema guard is only worth the caller that reaches it.
const publish = async (data: GitLabUserDetails): Promise<z.infer<typeof userInfoSchema>> => {
  const processor = new TestableUserETLProcessor(permissiveDependencies());
  return processor.runValidate(await processor.runTransform(data));
};

describe('UserETLProcessor.validate', () => {
  it('publishes the subject id the instance answered with, unchanged', async () => {
    const published = await publish(aUser({ id: 'gid://gitlab/User/7' }));

    expect(published.id).toBe('gid://gitlab/User/7');
  });

  it('coerces a webUrl that is not an http(s) URL to an empty string', async () => {
    const published = await publish(aUser({ webUrl: 'javascript:void(alert(origin))' }));

    expect(published.webUrl).toBe('');
    expect(collectStrings(published)).not.toContain('javascript:void(alert(origin))');
  });

  it('leaves an ordinary webUrl untouched', async () => {
    const published = await publish(aUser());

    expect(published.webUrl).toBe('https://gitlab.example.com/test-user');
  });

  it('resolves an avatar the instance serves against the instance', async () => {
    const published = await publish(aUser());

    expect(published.avatarUrl).toBe('https://gitlab.example.com/uploads/-/system/user/avatar/1/avatar.png');
  });

  // The digest is of the subject's login email, and fetching it discloses every reader to the host serving it.
  it.each([
    ['gravatar', 'https://secure.gravatar.com/avatar/2b2045861e8f3755438f420bda935dd0e35e77d2a?s=80&d=identicon'],
    ['libravatar', 'https://seccdn.libravatar.org/avatar/352640c402f5221fc7f0e4372926a324a75971c2?s=80'],
  ])('publishes no avatar the instance does not serve — %s', async (_name, avatarUrl) => {
    const published = await publish(aUser({ avatarUrl }));

    expect(published.avatarUrl).toBeNull();
    expect(collectStrings(published)).not.toContain(avatarUrl);
  });
});
