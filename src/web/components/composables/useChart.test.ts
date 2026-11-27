import { BarChart } from 'echarts/charts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { useChart } from './useChart';

const connected = new Set<FakeMutationObserver>();
let dark: boolean;

class FakeMutationObserver {
  constructor(readonly callback: () => void) {}
  observe() {
    connected.add(this);
  }
  disconnect() {
    connected.delete(this);
  }
}

function setTheme(next: boolean) {
  dark = next;
  for (const observer of [...connected]) observer.callback();
}

const scopes: ReturnType<typeof effectScope>[] = [];

beforeEach(() => {
  dark = false;
  connected.clear();
  vi.stubGlobal('document', {
    documentElement: { classList: { contains: (name: string) => name === 'gl-dark' && dark } },
  });
  vi.stubGlobal('MutationObserver', FakeMutationObserver);
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('useChart', () => {
  it('recolours a chart already on screen when gl-dark comes or goes', async () => {
    const scope = effectScope();
    scopes.push(scope);
    const used = scope.run(() => useChart([BarChart]));
    if (!used) throw new Error('the scope refused to run');
    const { chart, theme } = used;
    expect(chart.value.role('authored')).toBe('#c74816');

    setTheme(true);
    await nextTick();
    expect(chart.value.role('authored')).toBe('#fb8017');
    expect(theme.value.textStyle.color).toBe('#dcdbd9');

    setTheme(false);
    await nextTick();
    expect(chart.value.role('authored')).toBe('#c74816');
  });

  it('reads no colour from the page’s custom properties', () => {
    const getComputedStyle = vi.fn();
    vi.stubGlobal('getComputedStyle', getComputedStyle);
    const scope = effectScope();
    scopes.push(scope);
    scope.run(() => useChart([BarChart]).theme.value);
    expect(getComputedStyle).not.toHaveBeenCalled();
  });

  it('watches the root element through the one observer gl-dark already has', () => {
    const scope = effectScope();
    scopes.push(scope);
    scope.run(() => {
      useChart([BarChart]);
      useChart([BarChart]);
    });
    expect(connected.size).toBe(1);
  });
});
