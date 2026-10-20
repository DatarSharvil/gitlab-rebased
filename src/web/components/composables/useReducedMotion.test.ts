import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { REDUCED_MOTION, useReducedMotion } from './useReducedMotion';

let listeners: Set<() => void>;
let query: { matches: boolean; addEventListener: unknown; removeEventListener: unknown };
let asked: string[];

const scopes: ReturnType<typeof effectScope>[] = [];

function reader() {
  const scope = effectScope();
  scopes.push(scope);
  const reduced = scope.run(useReducedMotion);
  if (!reduced) throw new Error('the scope refused to run');
  return { reduced, unmount: () => scope.stop() };
}

beforeEach(() => {
  listeners = new Set();
  asked = [];
  query = {
    matches: false,
    addEventListener: (_: string, handler: () => void) => listeners.add(handler),
    removeEventListener: (_: string, handler: () => void) => listeners.delete(handler),
  };
  vi.stubGlobal('document', {});
  vi.stubGlobal('window', {
    matchMedia: (media: string) => {
      asked.push(media);
      return query;
    },
  });
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('useReducedMotion', () => {
  it('asks the browser whether the reader wants reduced motion', () => {
    query.matches = true;

    expect(reader().reduced.value).toBe(true);
    expect(asked).toContain(REDUCED_MOTION);
    expect(REDUCED_MOTION).toBe('(prefers-reduced-motion: reduce)');
  });

  it('follows the setting when it changes', () => {
    const only = reader();
    expect(only.reduced.value).toBe(false);

    query.matches = true;
    for (const handler of [...listeners]) handler();
    expect(only.reduced.value).toBe(true);
  });

  it('stops listening when the last reader goes', () => {
    const first = reader();
    const second = reader();

    first.unmount();
    expect(listeners.size).toBe(1);

    second.unmount();
    expect(listeners.size).toBe(0);
  });
});
