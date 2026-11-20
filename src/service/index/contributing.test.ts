import { describe, expect, it } from 'vitest';
import { contributingLine } from './contributing';

const IN_2026 = Date.UTC(2026, 10, 18);
const LINK = 'https://contributors.gitlab.com/?utm_source=gitlab-rebased&utm_medium=referral&utm_campaign=rebased-2026';

describe('the line pointing to GitLab’s contributor platform', () => {
  it('asks a signed-out reader without an account to start contributing', () => {
    expect(contributingLine('https://gitlab.com', false, IN_2026)).toEqual({
      lead: 'No GitLab account yet?',
      link: 'Start contributing to GitLab.',
      href: LINK,
      contentType: 'join',
    });
  });

  it('asks a signed-in reader to level up', () => {
    expect(contributingLine('https://gitlab.com', true, IN_2026)).toEqual({
      lead: 'Level up:',
      link: 'contribute to GitLab itself.',
      href: LINK,
      contentType: 'level_up',
    });
  });

  it('names the year it is in its campaign', () => {
    expect(contributingLine('https://gitlab.com', true, Date.UTC(2027, 0, 2))?.href).toContain(
      'utm_campaign=rebased-2027',
    );
  });

  it.each([
    ['a self-managed instance', 'https://gitlab.example.com'],
    ['another host under gitlab.com', 'https://staging.gitlab.com'],
    ['no sign-in at all', undefined],
  ])('is none on %s, whose accounts are not GitLab’s', (_case, instanceUrl) => {
    expect(contributingLine(instanceUrl, false, IN_2026)).toBeUndefined();
  });
});
