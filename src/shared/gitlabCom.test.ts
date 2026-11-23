import { describe, expect, it } from 'vitest';
import { onGitLabCom } from './gitlabCom';

describe('whether an instance is gitlab.com', () => {
  it.each([
    ['its origin', 'https://gitlab.com'],
    ['its origin with a path', 'https://gitlab.com/'],
  ])('holds for %s', (_case, instanceUrl) => {
    expect(onGitLabCom(instanceUrl)).toBe(true);
  });

  it.each([
    ['a self-managed instance', 'https://gitlab.example.com'],
    ['another host under gitlab.com', 'https://staging.gitlab.com'],
    ['gitlab.com over plain HTTP', 'http://gitlab.com'],
    ['no instance at all', undefined],
    ['an address that is not one', ''],
  ])('does not hold for %s', (_case, instanceUrl) => {
    expect(onGitLabCom(instanceUrl)).toBe(false);
  });
});
