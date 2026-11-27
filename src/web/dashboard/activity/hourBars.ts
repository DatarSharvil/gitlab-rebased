import type { ChartTheme } from '../../components/charts';
import { type DayPart, dayPartOf } from '../../figures/activity';

const PART_COLOR: Record<DayPart, (theme: ChartTheme) => string> = {
  night: ({ tokens }) => tokens.muted,
  morning: ({ hue }) => hue('orange', -1),
  afternoon: ({ hue }) => hue('orange'),
  evening: ({ hue }) => hue('purple'),
};

export const formatHour = (hour: number): string => `${hour % 12 || 12}${hour >= 12 ? 'PM' : 'AM'}`;

interface HourBar {
  value: number;
  itemStyle: ReturnType<ChartTheme['seriesFill']>;
  label?: { show: true; position: 'top'; formatter: string; color: string; fontSize: number };
}

export const hourBars = (
  hourly: number[],
  busiestHour: { hour: number; contributions: number } | null,
  theme: ChartTheme,
): HourBar[] =>
  hourly.map((value, hour) => ({
    value,
    itemStyle: theme.seriesFill(PART_COLOR[dayPartOf(hour)](theme)),
    ...(hour === busiestHour?.hour
      ? { label: { show: true, position: 'top', formatter: formatHour(hour), color: theme.tokens.text, fontSize: 10 } }
      : {}),
  }));
