import { computed, shallowRef, watch } from 'vue';
import { type ChartColors, chartColors, chartTheme } from '../charts';
import { useDarkMode } from './useDarkMode';

const read = (): ChartColors =>
  chartColors(
    typeof document === 'undefined' ? { getPropertyValue: () => '' } : getComputedStyle(document.documentElement),
  );

/** Canvas cannot read custom properties. */
export const useChartColors = () => {
  const colors = shallowRef(read());
  watch(useDarkMode(), () => {
    colors.value = read();
  });
  return colors;
};

export const useChartTheme = () => {
  const colors = useChartColors();
  return computed(() => chartTheme(colors.value));
};
