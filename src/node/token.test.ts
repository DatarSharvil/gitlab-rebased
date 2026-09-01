import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Logger } from './logger';
import { assertTokenOwner, tokenIsGranular, verifyToken } from './token';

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

function stubClient(options: { rest?: (url: string) => unknown } = {}) {
  const calls: string[] = [];
  const client = {
    async fetchRest<T>(url: string): Promise<T> {
      calls.push(url);
      if (url.endsWith('/api/v4/user')) {
        return { username: 'alice' } as T;
      }
      return (options.rest?.(url) ?? {}) as T;
    },
  };
  return { client, calls };
}

describe('tokenIsGranular', () => {
  const withSelf = (self: () => unknown) => stubClient({ rest: self }).client;

  it('reads the flag GitLab decides from', async () => {
    await expect(
      tokenIsGranular(
        withSelf(() => ({ granular: true })),
        'https://gitlab.com',
      ),
    ).resolves.toBe(true);
    await expect(
      tokenIsGranular(
        withSelf(() => ({ granular: false })),
        'https://gitlab.com',
      ),
    ).resolves.toBe(false);
  });

  it('treats an absent flag as a legacy token, because it predates granular tokens', async () => {
    await expect(
      tokenIsGranular(
        withSelf(() => ({})),
        'https://gitlab.com',
      ),
    ).resolves.toBe(false);
  });
});

describe('verifyToken', () => {
  const logger = new Logger();

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('accepts a token belonging to the reported user', async () => {
    const { client } = stubClient();
    await expect(verifyToken(client, 'https://gitlab.com', 'alice', logger)).resolves.toBe('alice');
  });

  it('rejects a token from a different account', async () => {
    const { client } = stubClient();
    await expect(verifyToken(client, 'https://gitlab.com', 'bob', logger)).rejects.toThrow(/report is for bob/);
  });

  // The access-level probe this replaced refused every fine-grained token, which is the token the
  // documented setup tells the user to create.
  it('asks nothing about the token beyond who owns it, so a fine-grained token starts a run', async () => {
    const { client, calls } = stubClient({
      rest: () => {
        throw new Error('a fine-grained token is refused here');
      },
    });
    await expect(verifyToken(client, 'https://gitlab.com', 'alice', logger)).resolves.toBe('alice');
    expect(calls).toEqual(['https://gitlab.com/api/v4/user']);
  });

  it('reports an unusable token without naming a scope only one token class has', async () => {
    const client = {
      async fetchRest<T>(): Promise<T> {
        throw new Error('401 Unauthorized');
      },
    };
    const attempt = verifyToken(client, 'https://gitlab.com', 'alice', logger);
    await expect(attempt).rejects.toThrow(/expired, revoked, or issued by a different instance/);
    await expect(attempt).rejects.not.toThrow(/read_api/);
  });

  it('reports a response it cannot read an owner out of', async () => {
    const client = {
      async fetchRest<T>(): Promise<T> {
        return {} as T;
      },
    };
    await expect(verifyToken(client, 'https://gitlab.com', 'alice', logger)).rejects.toThrow(/could not determine/);
  });
});
