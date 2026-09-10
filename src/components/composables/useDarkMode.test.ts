import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useDarkMode } from './useDarkMode';

type Observed = { target: unknown; options: MutationObserverInit | undefined };

const connected = new Set<FakeMutationObserver>();
let observed: Observed[] = [];
let classes: Set<string>;

class FakeMutationObserver {
  constructor(readonly callback: () => void) {}
  observe(target: unknown, options?: MutationObserverInit) {
    observed.push({ target, options });
    connected.add(this);
  }
  disconnect() {
    connected.delete(this);
  }
}

const documentElement = { classList: { contains: (name: string) => classes.has(name) } };

function setTheme(dark: boolean) {
  if (dark) classes.add('dark');
  else classes.delete('dark');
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
  observed = [];
  connected.clear();
  vi.stubGlobal('document', { documentElement });
  vi.stubGlobal('MutationObserver', FakeMutationObserver);
});

afterEach(() => {
  // The flag is one module-wide subscription, so a reader left standing leaks into the next test.
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('useDarkMode', () => {
  it('observes the document once however many components read the theme', () => {
    reader();
    reader();
    reader();

    expect(connected.size).toBe(1);
  });

  it('observes only the class attribute, so an unrelated attribute does not wake every reader', () => {
    reader();

    expect(observed).toEqual([{ target: documentElement, options: { attributes: true, attributeFilter: ['class'] } }]);
  });

  it('reports the theme the document is already carrying', () => {
    classes.add('dark');

    expect(reader().isDark.value).toBe(true);
  });

  it('follows the theme for every reader', () => {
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
