import { describe, expect, it } from 'vitest';
import { oncePerKey } from './once_per_key';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

describe('oncePerKey', () => {
  it('makes one request when many callers ask for the same key at once', async () => {
    let calls = 0;
    const gate = deferred<string>();
    const fetch = oncePerKey<string>();

    const results = Promise.all(
      Array.from({ length: 50 }, () =>
        fetch('issue-1', () => {
          calls++;
          return gate.promise;
        }),
      ),
    );

    gate.resolve('the issue');

    expect(await results).toEqual(Array.from({ length: 50 }, () => 'the issue'));
    expect(calls).toBe(1);
  });

  // The half `singleFlight` does not answer: a second caller is as likely to arrive after the first landed.
  it('answers a caller arriving after the first request settled, without asking again', async () => {
    let calls = 0;
    const fetch = oncePerKey<number>();
    const attempt = () => fetch('issue-1', () => Promise.resolve(++calls));

    expect(await attempt()).toBe(1);
    expect(await attempt()).toBe(1);
    expect(calls).toBe(1);
  });

  it('keeps different keys apart', async () => {
    const calls: string[] = [];
    const fetch = oncePerKey<string>();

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

  // The client has already sent it four more times, so a second caller would retry a refusal, not a wobble.
  it('remembers a failure, and gives every later caller the same one', async () => {
    let calls = 0;
    const fetch = oncePerKey<string>();
    const attempt = () =>
      fetch('issue-1', () => {
        calls++;
        return Promise.reject(new Error('404 Not Found'));
      });

    await expect(attempt()).rejects.toThrow('404');
    await expect(attempt()).rejects.toThrow('404');
    expect(calls).toBe(1);
  });
});
