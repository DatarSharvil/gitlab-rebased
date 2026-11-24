import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INCLUDE_PRIVATE_OPTION } from './config';
import { ConsoleLogger } from './run/logger';
import { ApiRequestError, LimitTooLong } from './run/request_failure';
import {
  type Answer,
  describing,
  MAY_NOT_READ_ITSELF,
  NOT_A_PERSONAL_ACCESS_TOKEN,
  refusing,
} from './testing/token_endpoints';
import { assertTokenOwner, grantsAreFiltered, readTokenClass, type TokenClass, verifyToken } from './token';

const reportOn = (username: string, publicOnly = false) => ({
  instanceUrl: 'https://gitlab.com',
  username,
  publicOnly,
});

describe('assertTokenOwner', () => {
  it('accepts a case difference, because GitLab usernames resolve case-insensitively', () => {
    expect(() => assertTokenOwner('Alice', 'alice')).not.toThrow();
    expect(() => assertTokenOwner('alice', 'ALICE')).not.toThrow();
  });

  it('names both accounts, so the user can tell which one is wrong', () => {
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow(/alice-personal/);
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow(/report is for alice/);
  });

  it('rejects a username that merely contains the target', () => {
    expect(() => assertTokenOwner('alice2', 'alice')).toThrow();
    expect(() => assertTokenOwner('alice', 'alice2')).toThrow();
  });

  it('offers the flag that reports on the target anyway', () => {
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow(`--${INCLUDE_PRIVATE_OPTION}`);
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

describe('readTokenClass', () => {
  const asTheClientThrows = (error: ApiRequestError): Error =>
    new Error('Failed to fetch REST after 1 attempts', { cause: error });

  const wrongClass = refusing(asTheClientThrows(NOT_A_PERSONAL_ACCESS_TOKEN));
  const mayNotReadItself = refusing(asTheClientThrows(MAY_NOT_READ_ITSELF));

  const classOf = (self: Answer): Promise<TokenClass> =>
    readTokenClass({ fetchRest: <T>() => self() as Promise<T> }, 'https://gitlab.com');

  it.each([
    ['the flag a granular token is reported by', describing({ granular: true }), 'granular'],
    ['a token every legacy scope reaches this endpoint with', describing({ granular: false }), 'legacy'],
    // The flag arrived in 18.11, which is after granular tokens existed to report.
    ['a token entity predating the flag', describing({ id: 1 }), 'legacy'],
  ] satisfies [string, Answer, TokenClass][])('reads %s as %s', async (_case, self, expected) => {
    await expect(classOf(self)).resolves.toBe(expected);
  });

  it.each([
    ['a granular token that may not read itself', mayNotReadItself],
    ['a token of another class than a personal access token', wrongClass],
  ] satisfies [string, Answer][])('leaves the class of %s undetermined', async (_case, self) => {
    await expect(classOf(self)).resolves.toBe('undetermined');
  });

  it.each([500, 404])('throws where the endpoint answers neither the token nor a refusal, but a %i', async (status) => {
    const failed = asTheClientThrows(new ApiRequestError(`Failed to fetch REST API: ${status}`, { status }));

    await expect(classOf(refusing(failed))).rejects.toBe(failed);
  });
});

describe('grantsAreFiltered', () => {
  it.each([
    ['legacy', false],
    ['granular', true],
    ['undetermined', true],
  ] satisfies [TokenClass, boolean][])('reads a %s token as filtered: %s', (tokenClass, filtered) => {
    expect(grantsAreFiltered(tokenClass)).toBe(filtered);
  });
});

describe('verifyToken', () => {
  const logger = new ConsoleLogger();

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects a token from a different account', async () => {
    const { client } = stubClient();
    await expect(verifyToken(client, reportOn('bob'), logger)).rejects.toThrow(/report is for bob/);
  });

  it('starts a run for a subject the token does not belong to, when the run is public-only', async () => {
    const { client } = stubClient();
    await expect(verifyToken(client, reportOn('bob', true), logger)).resolves.toBe('alice');
  });

  it('still refuses a token it cannot name an owner for, public-only or not', async () => {
    const client = {
      async fetchRest<T>(): Promise<T> {
        return {} as T;
      },
    };
    await expect(verifyToken(client, reportOn('bob', true), logger)).rejects.toThrow(/could not determine/);
  });

  it('asks nothing about the token beyond who owns it, so a fine-grained token starts a run', async () => {
    const { client, calls } = stubClient({
      rest: () => {
        throw new Error('a fine-grained token is refused here');
      },
    });
    await expect(verifyToken(client, reportOn('alice'), logger)).resolves.toBe('alice');
    expect(calls).toEqual(['https://gitlab.com/api/v4/user']);
  });

  it('reports an unusable token without naming a scope only one token class has', async () => {
    const client = {
      async fetchRest<T>(): Promise<T> {
        throw new Error('401 Unauthorized');
      },
    };
    const attempt = verifyToken(client, reportOn('alice'), logger);
    await expect(attempt).rejects.toThrow(/expired, revoked, or issued by a different instance/);
    await expect(attempt).rejects.not.toThrow(/read_api/);
  });

  it('stops on a rate limit asking for a longer wait than a run makes, saying so rather than blaming the token', async () => {
    const tooLong = new LimitTooLong(2 * 3_600_000, 3_600_000);
    const client = {
      async fetchRest<T>(): Promise<T> {
        throw tooLong;
      },
    };

    await expect(verifyToken(client, reportOn('alice'), logger)).rejects.toBe(tooLong);
  });
});
