import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, shallowRef, watch } from 'vue';
import { type ChartColors, chartColors, chartTheme } from '../charts';
import { useDarkMode } from './useDarkMode';

const read = (): ChartColors =>
  chartColors(
    typeof document === 'undefined' ? { getPropertyValue: () => '' } : getComputedStyle(document.documentElement),
  );

/** Canvas cannot read custom properties. */
export const useChart = (components: Parameters<typeof use>[0]) => {
  use(CanvasRenderer);
  use(components);
  const colors = shallowRef(read());
  watch(useDarkMode(), () => {
    colors.value = read();
  });
  return { colors, theme: computed(() => chartTheme(colors.value)) };
};
