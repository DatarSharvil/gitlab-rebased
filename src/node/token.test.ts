import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Logger } from './logger';
import { accessLevelsAreReadable, assertTokenOwner, unreadableAccessLevelMessage, verifyToken } from './token';

describe('assertTokenOwner', () => {
  it('accepts a token belonging to the user being reported on', () => {
    expect(() => assertTokenOwner('alice', 'alice')).not.toThrow();
  });

  it('accepts a case difference, because GitLab usernames resolve case-insensitively', () => {
    expect(() => assertTokenOwner('Alice', 'alice')).not.toThrow();
    expect(() => assertTokenOwner('alice', 'ALICE')).not.toThrow();
  });

  it('rejects a token from a different account', () => {
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow();
  });

  it('names both accounts, so the user can tell which one is wrong', () => {
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow(/alice-personal/);
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow(/report is for alice/);
  });

  it('rejects a username that merely contains the target', () => {
    expect(() => assertTokenOwner('alice2', 'alice')).toThrow();
    expect(() => assertTokenOwner('alice', 'alice2')).toThrow();
  });
});

describe('accessLevelsAreReadable', () => {
  const readable = { accessLevel: { stringValue: 'OWNER' } };
  const denied = { accessLevel: null };

  it('passes a token that can read every access level', () => {
    expect(accessLevelsAreReadable([readable, { accessLevel: { stringValue: 'DEVELOPER' } }])).toBe(true);
  });

  it('passes when there are no memberships, because nothing downstream can break on them', () => {
    expect(accessLevelsAreReadable([])).toBe(true);
  });

  it('fails when a node carries no access level at all', () => {
    expect(accessLevelsAreReadable([denied])).toBe(false);
  });

  it('fails when the access level object is present but its value is not', () => {
    expect(accessLevelsAreReadable([{ accessLevel: { stringValue: null } }])).toBe(false);
  });

  it('fails on a partial read, which would silently shrink the project list', () => {
    expect(accessLevelsAreReadable([readable, denied])).toBe(false);
  });
});

describe('unreadableAccessLevelMessage', () => {
  it('names the token type and the UI option that fixes it', () => {
    const message = unreadableAccessLevelMessage(true);
    expect(message).toMatch(/fine-grained/);
    expect(message).toMatch(/"Legacy token"/);
    expect(message).toMatch(/read_api/);
  });

  it('does not claim the token is fine-grained when it is not', () => {
    expect(unreadableAccessLevelMessage(false)).not.toMatch(/fine-grained/);
  });

  it('does not claim the token is fine-grained when the token type could not be read', () => {
    expect(unreadableAccessLevelMessage(undefined)).not.toMatch(/fine-grained/);
  });
});

describe('verifyToken', () => {
  const memberships = (nodes: unknown[]) => ({ user: { projectMemberships: { nodes } } });
  const READABLE = memberships([{ accessLevel: { stringValue: 'OWNER' } }]);
  const DENIED = memberships([{ accessLevel: null }]);

  function stubClient(options: { probe: unknown | (() => never); granular?: boolean; selfFails?: boolean }) {
    const calls: string[] = [];
    const client = {
      async fetchRest<T>(url: string): Promise<T> {
        calls.push(url);
        if (url.endsWith('/api/v4/user')) {
          return { username: 'alice' } as T;
        }
        if (options.selfFails) {
          throw new Error('404 Not Found');
        }
        return { granular: options.granular } as T;
      },
      async fetchGql<T>(): Promise<T> {
        calls.push('gql');
        if (typeof options.probe === 'function') {
          (options.probe as () => never)();
        }
        return options.probe as T;
      },
    };
    return { client, calls };
  }

  const logger = new Logger();

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('accepts a token that can read access levels', async () => {
    const { client } = stubClient({ probe: READABLE });
    await expect(verifyToken(client, 'https://gitlab.com', 'alice', logger)).resolves.toBe('alice');
  });

  it('never asks what type a working token is', async () => {
    const { client, calls } = stubClient({ probe: READABLE });
    await verifyToken(client, 'https://gitlab.com', 'alice', logger);
    expect(calls.some((call) => call.includes('personal_access_tokens/self'))).toBe(false);
  });

  it('rejects a token that cannot read access levels, and names it as fine-grained', async () => {
    const { client } = stubClient({ probe: DENIED, granular: true });
    await expect(verifyToken(client, 'https://gitlab.com', 'alice', logger)).rejects.toThrow(/fine-grained/);
  });

  it('still rejects when the token type cannot be read, without guessing at the cause', async () => {
    const { client } = stubClient({ probe: DENIED, selfFails: true });
    const attempt = verifyToken(client, 'https://gitlab.com', 'alice', logger);
    await expect(attempt).rejects.toThrow(/cannot read project access levels/);
    await expect(attempt).rejects.not.toThrow(/fine-grained/);
  });

  it('accepts a user with no memberships, which cannot break downstream', async () => {
    const { client } = stubClient({ probe: memberships([]) });
    await expect(verifyToken(client, 'https://gitlab.com', 'alice', logger)).resolves.toBe('alice');
  });

  it('does not turn an unreachable probe into a new way for the run to fail', async () => {
    const { client } = stubClient({
      probe: () => {
        throw new Error('network unreachable');
      },
    });
    await expect(verifyToken(client, 'https://gitlab.com', 'alice', logger)).resolves.toBe('alice');
  });

  it('does not fail an instance whose GraphQL schema has no such field', async () => {
    const { client } = stubClient({ probe: { user: null } });
    await expect(verifyToken(client, 'https://gitlab.com', 'alice', logger)).resolves.toBe('alice');
  });

  it('checks the account before the capability, so a wrong-account token costs one call', async () => {
    const { client, calls } = stubClient({ probe: READABLE });
    await expect(verifyToken(client, 'https://gitlab.com', 'bob', logger)).rejects.toThrow(/report is for bob/);
    expect(calls).toEqual(['https://gitlab.com/api/v4/user']);
  });
});
