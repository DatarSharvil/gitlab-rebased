import { describe, expect, it } from 'vitest';
import { buildFixtures } from './builders';
import { buildWorld } from './world';

const aFixtureBundle = () =>
  buildFixtures(
    buildWorld({ year: 2026, username: 'rebased-demo', instanceUrl: 'https://gitlab.com', seed: 20261201 }),
  );

describe('buildFixtures', () => {
  it('generates collaborators both with and without an avatar', () => {
    const { users } = aFixtureBundle().user_details;

    expect(users.filter((user) => user.avatarUrl === null).length).toBeGreaterThan(0);
    expect(users.filter((user) => user.avatarUrl !== null).length).toBeGreaterThan(0);
  });

  it('generates only avatars the instance serves, because a run writes nothing else to disk', () => {
    const { users } = aFixtureBundle().user_details;

    for (const user of users) {
      if (user.avatarUrl !== null) {
        expect(new URL(user.avatarUrl).origin).toBe('https://gitlab.com');
      }
    }
  });
});
