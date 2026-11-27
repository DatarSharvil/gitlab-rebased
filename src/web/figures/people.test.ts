import { describe, expect, it } from 'vitest';
import { isCollaborator, isPerson } from './people';

describe('isPerson', () => {
  it.each([
    ['the per-project bot one island matched by pattern', 'project_7_bot'],
    ['a later bot of the same project, which the pattern also matches', 'project_7_bot2'],
    ['the instance bot three of them named', 'gitlab-bot'],
    ['the placeholder the CLI writes where an author was deleted', 'unknown'],
    ['GitLab Duo, which reviews and comments as a user', 'GitLabDuo'],
    ['a service bot named, as GitLab names its bots, with a -bot suffix', 'gitlab-dependency-update-bot'],
    ['the bot behind a group access token', 'group_4242_bot_7f3a9c'],
    ['an instance service account', 'service_account_5c0ffee'],
    ['a group service account', 'service_account_group_4242_b81d2e'],
  ])('reads %s as nobody', (_rule, username) => {
    expect(isPerson(username)).toBe(false);
  });

  it.each(['project_bot', 'robotics', 'ghost-writer', 'bot-builder', 'duo', 'group_bot', 'service_accountant'])(
    'reads %s as somebody, because a name a rule half matches is still a person',
    (username) => {
      expect(isPerson(username)).toBe(true);
    },
  );
});

describe('isCollaborator', () => {
  it('is anybody but the reader who is a person', () => {
    expect(isCollaborator('ada', 'reader')).toBe(true);
  });

  it('is not the reader, who every figure is counted for rather than counted in', () => {
    expect(isCollaborator('reader', 'reader')).toBe(false);
  });

  it('is nobody the person test rules out', () => {
    expect(isCollaborator('gitlab-bot', 'reader')).toBe(false);
  });
});
