import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useDarkMode } from './useDarkMode';

const connected = new Set<FakeMutationObserver>();
let classes: Set<string>;

class FakeMutationObserver {
  constructor(readonly callback: () => void) {}
  observe() {
    connected.add(this);
  }
  disconnect() {
    connected.delete(this);
  }
}

const documentElement = { classList: { contains: (name: string) => classes.has(name) } };

function setTheme(dark: boolean) {
  if (dark) classes.add('gl-dark');
  else classes.delete('gl-dark');
  for (const observer of [...connected]) observer.callback();
}

const scopes: ReturnType<typeof effectScope>[] = [];

function reader() {
  const scope = effectScope();
  scopes.push(scope);
  const isDark = scope.run(useDarkMode);
  if (!isDark) throw new Error('the scope refused to run');
  return { isDark, unmount: () => scope.stop() };
}

beforeEach(() => {
  classes = new Set();
  connected.clear();
  vi.stubGlobal('document', { documentElement });
  vi.stubGlobal('MutationObserver', FakeMutationObserver);
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('useDarkMode', () => {
  it('follows gl-dark on the root element for every reader', () => {
    const first = reader();
    const second = reader();

    setTheme(true);
    expect([first.isDark.value, second.isDark.value]).toEqual([true, true]);

    setTheme(false);
    expect([first.isDark.value, second.isDark.value]).toEqual([false, false]);
  });

  it('disconnects the observer when the last reader goes', () => {
    const first = reader();
    const second = reader();

    first.unmount();
    expect(connected.size).toBe(1);

    second.unmount();
    expect(connected.size).toBe(0);
  });
});
