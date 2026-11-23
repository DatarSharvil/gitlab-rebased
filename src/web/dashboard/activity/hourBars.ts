import type { ChartColors } from '../../components/charts';
import { type DayPart, dayPartOf } from '../../figures/activity';

const PART_COLOR: Record<DayPart, (colors: ChartColors) => string> = {
  night: ({ neutral }) => neutral,
  morning: ({ step }) => step.orange[300],
  afternoon: ({ hue }) => hue.orange,
  evening: ({ hue }) => hue.purple,
};

export const formatHour = (hour: number): string => `${hour % 12 || 12}${hour >= 12 ? 'PM' : 'AM'}`;

interface HourBar {
  value: number;
  itemStyle: { color: string };
  label?: { show: true; position: 'top'; formatter: string; color: string; fontSize: number };
}

export const hourBars = (
  hourly: number[],
  busiestHour: { hour: number; contributions: number },
  colors: ChartColors,
): HourBar[] =>
  hourly.map((value, hour) => ({
    value,
    itemStyle: { color: PART_COLOR[dayPartOf(hour)](colors) },
    ...(hour === busiestHour.hour && busiestHour.contributions > 0
      ? { label: { show: true, position: 'top', formatter: formatHour(hour), color: colors.text, fontSize: 10 } }
      : {}),
  }));
