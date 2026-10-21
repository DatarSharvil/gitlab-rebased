import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { MOBILE_BREAKPOINT, useIsMobile } from './useIsMobile';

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
  vi.stubGlobal('document', {});
  vi.stubGlobal('window', fakeWindow);
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('useIsMobile', () => {
  it('switches where the stylesheet does, at the @gitlab/ui preset’s sm breakpoint', () => {
    const { theme } = createRequire(import.meta.url)('@gitlab/ui/tailwind.defaults.js');

    expect(`${MOBILE_BREAKPOINT}px`).toBe(theme.screens.sm);
  });

  it('is mobile below the breakpoint and not at it', () => {
    const only = reader();

    resizeTo(575);
    expect(only.isMobile.value).toBe(true);

    resizeTo(576);
    expect(only.isMobile.value).toBe(false);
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
