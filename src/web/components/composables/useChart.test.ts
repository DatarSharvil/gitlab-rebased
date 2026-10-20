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

const AXIS_TEXT = { light: '#737278', dark: '#a4a3a8' };

const styles = {
  getPropertyValue: (token: string) =>
    token === '--gl-chart-axis-text-color' ? AXIS_TEXT[dark ? 'dark' : 'light'] : '',
};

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
  vi.stubGlobal('getComputedStyle', () => styles);
  vi.stubGlobal('MutationObserver', FakeMutationObserver);
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('useChart', () => {
  it('reads the tokens and the theme again when gl-dark comes or goes, for a chart already on screen', async () => {
    const scope = effectScope();
    scopes.push(scope);
    const chart = scope.run(() => useChart([BarChart]));
    if (!chart) throw new Error('the scope refused to run');
    const { colors, theme } = chart;
    expect(colors.value.axisText).toBe(AXIS_TEXT.light);

    setTheme(true);
    await nextTick();
    expect(colors.value.axisText).toBe(AXIS_TEXT.dark);
    expect(theme.value.legend.textStyle.color).toBe(AXIS_TEXT.dark);

    setTheme(false);
    await nextTick();
    expect(colors.value.axisText).toBe(AXIS_TEXT.light);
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
