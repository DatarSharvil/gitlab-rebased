import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { collectStrings, permissiveDependencies } from '../testing/etl_harness';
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
    id: 'gid://gitlab/User/1',
    username: 'test-user',
    name: 'Test User',
    publicEmail: '',
    state: 'active',
    avatarUrl: '/uploads/-/system/user/avatar/1/avatar.png',
    webUrl: 'https://gitlab.example.com/test-user',
    createdAt: '2020-06-02T11:04:00Z',
    bot: false,
    location: '',
    bio: '',
    jobTitle: '',
    organization: '',
    status: { emoji: '', message: '', messageHtml: '' },
    pronouns: '',
    projectMemberships: { nodes: [] },
    ...overrides,
  },
});

// What `process()` runs: transform, then validate. A schema guard is only worth what the caller
// that reaches it is worth.
const publish = async (data: GitLabUserDetails): Promise<z.infer<typeof userInfoSchema>> => {
  const processor = new TestableUserETLProcessor(permissiveDependencies());
  return processor.runValidate(await processor.runTransform(data));
};

describe('UserETLProcessor.validate', () => {
  it('coerces a webUrl that is not an http(s) URL to an empty string', async () => {
    const published = await publish(aUser({ webUrl: 'javascript:void(alert(origin))' }));

    expect(published.webUrl).toBe('');
    expect(collectStrings(published)).not.toContain('javascript:void(alert(origin))');
  });

  it('leaves an ordinary webUrl untouched', async () => {
    const published = await publish(aUser());

    expect(published.webUrl).toBe('https://gitlab.example.com/test-user');
  });
});
