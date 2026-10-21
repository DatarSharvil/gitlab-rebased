import { describe, expect, it } from 'vitest';
import { userInfoSchema } from '~/cli/user_info/user_schema';
import { SUBJECTS } from './subjectFixtures';

describe('the subject fixtures', () => {
  it('parse as the user info a run writes', () => {
    for (const subject of Object.values(SUBJECTS)) {
      expect(userInfoSchema.parse(subject)).toEqual(subject);
    }
  });

  it('include a subject with no avatar, who gets the initials fallback', () => {
    expect(SUBJECTS.noAvatar.avatarUrl).toBeNull();
  });

  it('include a name over 40 characters, which the cover has to wrap', () => {
    expect(SUBJECTS.longName.name.length).toBeGreaterThan(40);
  });
});
