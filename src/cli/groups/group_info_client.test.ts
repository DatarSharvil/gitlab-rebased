import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import { Logger } from '../logger';
import { ApiRequestError } from '../request_failure';
import { testConfig } from '../testing/etl_harness';
import { GroupInfoClient } from './group_info_client';

class SilentLogger extends Logger {
  readonly errors: string[] = [];
  override info(): void {}
  override success(): void {}
  override warning(): void {}
  override debug(): void {}
  override safe(): void {}
  override pastel(): void {}
  override error(message: string): void {
    this.errors.push(message);
  }
}

/**
 * Real `GET /api/v4/groups/:id` responses, reduced to the fields the classification reads.
 * `ip_restriction_ranges` is exposed only where `group_ip_restriction` is licensed, so it is
 * absent from every instance below Premium — which includes gitlab.com's own Free plan.
 */
const RESPONSES = {
  // gitlab.com, Ultimate (gitlab-org): the only shape the code was ever written against.
  premium: {
    id: 9970,
    name: 'GitLab.org',
    full_path: 'gitlab-org',
    visibility: 'public',
    parent_id: null,
    share_with_group_lock: false,
    ip_restriction_ranges: null,
  },
  // gitlab.com, Free plan (ClearURLs). No `ip_restriction_ranges` key at all.
  free: {
    id: 8943985,
    name: 'ClearURLs',
    full_path: 'ClearURLs',
    visibility: 'public',
    parent_id: null,
    share_with_group_lock: false,
  },
  // Community Edition (invent.kde.org). The EE entity never loads, so the key is absent here too.
  communityEdition: {
    id: 1551,
    name: 'Network',
    full_path: 'network',
    visibility: 'public',
    parent_id: null,
    share_with_group_lock: false,
  },
} as const;

// GitLab joins the configured ranges with commas; it is a string, and never an array.
const RESTRICTED = { ...RESPONSES.premium, ip_restriction_ranges: '192.168.0.0/24,10.0.0.0/8' };

const clientFor = (response: unknown, overrides: Partial<ETLConfig> = {}) => {
  const config = testConfig(overrides);
  const logger = new SilentLogger();
  const api = new GitLabApiClient(config.token, config.instanceUrl, logger);
  const fetchRest = vi.spyOn(api, 'fetchRest').mockResolvedValue(response as never);
  return { groupInfoClient: new GroupInfoClient(api, logger, config), logger, fetchRest };
};

describe('isGroupVisible', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('publishes a public group on a Premium instance, which reports no restriction', async () => {
    const { groupInfoClient } = clientFor(RESPONSES.premium);
    await expect(groupInfoClient.isGroupVisible('gitlab-org', 'fullPath')).resolves.toMatchObject({ isVisible: true });
  });

  it('publishes a public group on gitlab.com Free, where the attribute is absent', async () => {
    const { groupInfoClient } = clientFor(RESPONSES.free);
    await expect(groupInfoClient.isGroupVisible('ClearURLs', 'fullPath')).resolves.toMatchObject({ isVisible: true });
  });

  it('publishes a public group on Community Edition, where the attribute is absent', async () => {
    const { groupInfoClient } = clientFor(RESPONSES.communityEdition);
    await expect(groupInfoClient.isGroupVisible('network', 'fullPath')).resolves.toMatchObject({ isVisible: true });
  });

  // Every other redaction reason also answers `isVisible: false`, so a schema that rejected the
  // comma-joined string outright would pass this on the fail-closed path without ever reading it.
  it('redacts a group that really does restrict access by IP range, on that ground', async () => {
    const { groupInfoClient, logger } = clientFor(RESTRICTED);
    await expect(groupInfoClient.isGroupVisible('gitlab-org', 'fullPath')).resolves.toEqual({
      isVisible: false,
      reason: 'Group restricts access by IP range',
    });
    expect(logger.errors).toEqual([]);
  });

  it('redacts a non-public group', async () => {
    const { groupInfoClient } = clientFor({ ...RESPONSES.free, visibility: 'private' });
    await expect(groupInfoClient.isGroupVisible('ClearURLs', 'fullPath')).resolves.toMatchObject({ isVisible: false });
  });

  it('redacts a group that locks sharing', async () => {
    const { groupInfoClient } = clientFor({ ...RESPONSES.free, share_with_group_lock: true });
    await expect(groupInfoClient.isGroupVisible('ClearURLs', 'fullPath')).resolves.toMatchObject({ isVisible: false });
  });

  const clientRejecting = (error: unknown) => {
    const config = testConfig();
    const logger = new SilentLogger();
    const api = new GitLabApiClient(config.token, config.instanceUrl, logger);
    vi.spyOn(api, 'fetchRest').mockRejectedValue(error);
    return { groupInfoClient: new GroupInfoClient(api, logger, config), api };
  };

  const refusal = (status: number) =>
    new Error('Failed to fetch REST /groups/:group after 1 attempts', {
      cause: new ApiRequestError(`${status} Forbidden`, { status }),
    });

  // A group outside the token's reach and a group that is private to you are the same disposition
  // from different causes, and redacting is the safe direction for both.
  it.each([
    [403, { refused: 1, notFound: 0, absent: 0 }],
    [404, { refused: 0, notFound: 1, absent: 0 }],
  ])('redacts on a %i, and counts it', async (status, counts) => {
    const { groupInfoClient, api } = clientRejecting(refusal(status));

    await expect(groupInfoClient.isGroupVisible('ClearURLs', 'fullPath')).resolves.toMatchObject({ isVisible: false });
    expect(api.unreachable.drain()).toEqual(counts);
  });

  /**
   * This call used to be wrapped in a `catch` that returned `undefined` for everything, so a
   * transient server error redacted a record and said nothing — and #121 made 5xx retryable
   * everywhere except here, because here it never reached the retry classifier as a failure.
   */
  it('fails the run on a server error rather than redacting over it', async () => {
    const { groupInfoClient } = clientRejecting(
      new Error('Failed to fetch REST /groups/:group after 5 attempts', {
        cause: new ApiRequestError('500 Internal Server Error', { status: 500 }),
      }),
    );

    await expect(groupInfoClient.isGroupVisible('ClearURLs', 'fullPath')).rejects.toThrow(/after 5 attempts/);
  });

  it('fails the run on a rejected token rather than redacting over it', async () => {
    const { groupInfoClient } = clientRejecting(
      new Error('Failed to fetch REST /groups/:group after 1 attempts', {
        cause: new ApiRequestError('401 Unauthorized', { status: 401 }),
      }),
    );

    await expect(groupInfoClient.isGroupVisible('ClearURLs', 'fullPath')).rejects.toThrow(/after 1 attempts/);
  });
});

describe('fetchGroupDetails', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('accepts every real response shape', async () => {
    for (const response of Object.values(RESPONSES)) {
      const { groupInfoClient } = clientFor(response);
      await expect(groupInfoClient.fetchGroupDetails(response.full_path, 'fullPath')).resolves.toBeDefined();
    }
  });

  it('rejects a response missing a field the classification reads', async () => {
    const { full_path: _dropped, ...withoutFullPath } = RESPONSES.free;
    const { groupInfoClient, logger } = clientFor(withoutFullPath);

    await expect(groupInfoClient.fetchGroupDetails('ClearURLs', 'fullPath')).resolves.toBeUndefined();
    expect(logger.errors.join('\n')).toMatch(/full_path/);
  });

  it('names the failing fields without echoing the response', async () => {
    const { groupInfoClient, logger } = clientFor({
      ...RESPONSES.free,
      share_with_group_lock: { secret: 'internal-group-setting' },
    });

    await expect(groupInfoClient.fetchGroupDetails('ClearURLs', 'fullPath')).resolves.toBeUndefined();
    expect(logger.errors.join('\n')).toMatch(/share_with_group_lock/);
    expect(logger.errors.join('\n')).not.toMatch(/internal-group-setting/);
  });

  // The other direction of that rule: a field nothing reads must not be able to redact.
  it('reads a response that carries no name', async () => {
    const { name: _dropped, ...withoutName } = RESPONSES.free;
    const { groupInfoClient } = clientFor(withoutName);

    await expect(groupInfoClient.fetchGroupDetails('ClearURLs', 'fullPath')).resolves.toBeDefined();
  });

  // A root-level failure produces one issue with an empty path, so a bare field list would log a
  // dangling colon and say nothing at all about a response that is not a group.
  it.each([
    ['an array', [], 'array'],
    ['a JSON string', 'unauthorized', 'string'],
    ['null', null, 'null'],
    ['a number', 42, 'number'],
  ])('says what it got when the response is %s, not a group', async (_label, response, expected) => {
    const { groupInfoClient, logger } = clientFor(response);

    await expect(groupInfoClient.fetchGroupDetails('ClearURLs', 'fullPath')).resolves.toBeUndefined();
    expect(logger.errors.join('\n')).toMatch(new RegExp(`not an object, but ${expected}`));
  });

  it('does not echo a response that is a bare string', async () => {
    const { groupInfoClient, logger } = clientFor('token 5f4dcc3b5aa765d61d8327deb882cf99 rejected');

    await expect(groupInfoClient.fetchGroupDetails('ClearURLs', 'fullPath')).resolves.toBeUndefined();
    expect(logger.errors.join('\n')).not.toMatch(/5f4dcc3b/);
  });

  it('carries forward only the fields the classification reads', async () => {
    const { groupInfoClient } = clientFor({ ...RESPONSES.free, ldap_cn: 'cn=engineering,ou=groups,dc=example,dc=com' });

    const details = await groupInfoClient.fetchGroupDetails('ClearURLs', 'fullPath');
    expect(details).toBeDefined();
    expect(Object.keys(details ?? {})).not.toContain('ldap_cn');
  });
});

describe('parent group visibility', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('redacts a public subgroup whose parent restricts access by IP range', async () => {
    const config = testConfig();
    const logger = new SilentLogger();
    const api = new GitLabApiClient(config.token, config.instanceUrl, logger);
    vi.spyOn(api, 'fetchRest').mockImplementation(async (url: string) =>
      url.endsWith('/9970') ? RESTRICTED : { ...RESPONSES.free, full_path: 'ClearURLs/sub', id: 1, parent_id: 9970 },
    );

    const groupInfoClient = new GroupInfoClient(api, logger, config);
    await expect(groupInfoClient.isGroupVisible('ClearURLs/sub', 'fullPath')).resolves.toMatchObject({
      isVisible: false,
    });
  });

  it('publishes a public subgroup on a Free parent, where neither reports a restriction', async () => {
    const config = testConfig();
    const logger = new SilentLogger();
    const api = new GitLabApiClient(config.token, config.instanceUrl, logger);
    vi.spyOn(api, 'fetchRest').mockImplementation(async (url: string) =>
      url.endsWith('/8943985')
        ? RESPONSES.free
        : { ...RESPONSES.free, full_path: 'ClearURLs/sub', id: 1, parent_id: 8943985 },
    );

    const groupInfoClient = new GroupInfoClient(api, logger, config);
    await expect(groupInfoClient.isGroupVisible('ClearURLs/sub', 'fullPath')).resolves.toMatchObject({
      isVisible: true,
    });
  });
});
