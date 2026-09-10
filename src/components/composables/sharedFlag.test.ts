import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, type ShallowRef } from 'vue';
import { sharedFlag } from './sharedFlag';

/** A source the test drives by hand, counting how many times it is subscribed to at once. */
function fakeSource() {
  let value = false;
  let subscriptions = 0;
  let changed: (() => void) | null = null;

  return {
    use: sharedFlag(
      () => value,
      (notify) => {
        subscriptions += 1;
        changed = notify;
        return () => {
          subscriptions -= 1;
          changed = null;
        };
      },
    ),
    get subscriptions() {
      return subscriptions;
    },
    /** What the source does when nothing is watching it: the value moves and no one is told. */
    setQuietly(next: boolean) {
      value = next;
    },
    set(next: boolean) {
      value = next;
      changed?.();
    },
  };
}

const scopes: ReturnType<typeof effectScope>[] = [];

/** A component's hold on the flag: it reads inside a scope, and lets go when the scope stops. */
function reader(use: () => Readonly<ShallowRef<boolean>>) {
  const scope = effectScope();
  scopes.push(scope);
  const flag = scope.run(use);
  if (!flag) throw new Error('the scope refused to run');
  return { flag, unmount: () => scope.stop() };
}

beforeEach(() => {
  vi.stubGlobal('document', {});
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('sharedFlag', () => {
  it('subscribes once however many readers there are', () => {
    const source = fakeSource();

    reader(source.use);
    reader(source.use);
    reader(source.use);

    expect(source.subscriptions).toBe(1);
  });

  it('gives every reader the change', () => {
    const source = fakeSource();
    const first = reader(source.use);
    const second = reader(source.use);

    source.set(true);

    expect([first.flag.value, second.flag.value]).toEqual([true, true]);
  });

  it('keeps the subscription until the last reader goes', () => {
    const source = fakeSource();
    const first = reader(source.use);
    const second = reader(source.use);

    first.unmount();
    expect(source.subscriptions).toBe(1);

    second.unmount();
    expect(source.subscriptions).toBe(0);
  });

  it('subscribes again for a reader that arrives after the last one left, and reads what it missed', () => {
    const source = fakeSource();
    reader(source.use).unmount();

    source.setQuietly(true);
    const later = reader(source.use);

    expect(source.subscriptions).toBe(1);
    expect(later.flag.value).toBe(true);
  });

  it('subscribes to nothing where there is no document, so a server render reads false', () => {
    vi.stubGlobal('document', undefined);
    const source = fakeSource();
    source.setQuietly(true);

    const only = reader(source.use);

    expect(source.subscriptions).toBe(0);
    expect(only.flag.value).toBe(false);
  });
});
