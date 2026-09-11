import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useIsMobile } from './useIsMobile';

let listeners: Map<string, Set<() => void>>;
let fakeWindow: { innerWidth: number; addEventListener: unknown; removeEventListener: unknown };

function resizeTo(width: number) {
  fakeWindow.innerWidth = width;
  for (const handler of [...(listeners.get('resize') ?? [])]) handler();
}

const scopes: ReturnType<typeof effectScope>[] = [];

function reader() {
  const scope = effectScope();
  scopes.push(scope);
  const isMobile = scope.run(useIsMobile);
  if (!isMobile) throw new Error('the scope refused to run');
  return { isMobile, unmount: () => scope.stop() };
}

beforeEach(() => {
  listeners = new Map();
  fakeWindow = {
    innerWidth: 1024,
    addEventListener: (type: string, handler: () => void) => {
      const forType = listeners.get(type) ?? new Set();
      forType.add(handler);
      listeners.set(type, forType);
    },
    removeEventListener: (type: string, handler: () => void) => {
      listeners.get(type)?.delete(handler);
    },
  };
  // `sharedFlag` asks whether there is a browser at all before it reads or watches anything, and
  // the document is what it asks.
  vi.stubGlobal('document', {});
  vi.stubGlobal('window', fakeWindow);
});

afterEach(() => {
  // The flag is one module-wide listener, so a reader left standing leaks into the next test.
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('useIsMobile', () => {
  it('listens once however many components read the breakpoint', () => {
    reader();
    reader();
    reader();

    expect(listeners.get('resize')?.size).toBe(1);
  });

  it('is mobile below the breakpoint and not at it', () => {
    const only = reader();

    resizeTo(639);
    expect(only.isMobile.value).toBe(true);

    resizeTo(640);
    expect(only.isMobile.value).toBe(false);
  });

  it('reports the width the window already has', () => {
    fakeWindow.innerWidth = 320;

    expect(reader().isMobile.value).toBe(true);
  });

  it('follows a resize for every reader', () => {
    const first = reader();
    const second = reader();

    resizeTo(375);

    expect([first.isMobile.value, second.isMobile.value]).toEqual([true, true]);
  });

  it('removes the listener when the last reader goes', () => {
    const first = reader();
    const second = reader();

    first.unmount();
    expect(listeners.get('resize')?.size).toBe(1);

    second.unmount();
    expect(listeners.get('resize')?.size).toBe(0);
  });
});
