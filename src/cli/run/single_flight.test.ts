import { describe, expect, it } from 'vitest';
import { singleFlight } from './single_flight';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('singleFlight', () => {
  it('makes one request when many callers ask for the same key at once', async () => {
    let calls = 0;
    const gate = deferred<string>();
    const fetch = singleFlight<string>();

    const results = Promise.all(
      Array.from({ length: 50 }, () =>
        fetch('project-1', () => {
          calls++;
          return gate.promise;
        }),
      ),
    );

    gate.resolve('the project');

    expect(await results).toEqual(Array.from({ length: 50 }, () => 'the project'));
    expect(calls).toBe(1);
  });

  it('keeps different keys apart', async () => {
    const calls: string[] = [];
    const fetch = singleFlight<string>();

    await Promise.all(
      ['a', 'b', 'a', 'b'].map((key) =>
        fetch(key, () => {
          calls.push(key);
          return Promise.resolve(key);
        }),
      ),
    );

    expect(calls.sort()).toEqual(['a', 'b']);
  });

  it('does not remember a failure, so a transient error is retried rather than cached', async () => {
    let calls = 0;
    const fetch = singleFlight<string>();
    const attempt = () =>
      fetch('group-1', () => {
        calls++;
        return calls === 1 ? Promise.reject(new Error('500 Internal Server Error')) : Promise.resolve('the group');
      });

    await expect(attempt()).rejects.toThrow('500');
    await expect(attempt()).resolves.toBe('the group');
    expect(calls).toBe(2);
  });

  it('does not remember a success either, leaving that to the caller\u2019s own cache', async () => {
    let calls = 0;
    const fetch = singleFlight<number>();
    const attempt = () => fetch('k', () => Promise.resolve(++calls));

    expect(await attempt()).toBe(1);
    expect(await attempt()).toBe(2);
  });
});
