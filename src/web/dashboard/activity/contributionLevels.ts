import type { chartTheme } from '../../components/charts';
import { pluralize } from '../../components/utils';

// GitLab's contribution calendar shades 1–9, 10–19, 20–29 and 30 or more contributions apart.
export const contributionLevel = (count: number): number => Math.min(Math.floor(count / 10), 3) + 1;

const CALENDAR = { markPx: 12, floor: 0.55 };

export const textureId = (level: number): string => `contribution-level-${level}`;

export const calendarLook = <Image>({ tokens, ramp, echarts, valueFill }: ReturnType<typeof chartTheme<Image>>) => {
  const levels = ramp(4);
  const legend = [tokens.split, ...levels];
  const fills = ['transparent', ...levels.map((_, level) => `url(#${textureId(level)})`)];
  const { backgroundColor, borderColor, textStyle, extraCssText } = echarts.tooltip;
  const frame = `background:${backgroundColor};border:1px solid ${borderColor};color:${textStyle.color};font-size:${textStyle.fontSize}px;padding:5px 9px;${extraCssText}`;
  return {
    legend,
    textures: levels.map((_, level) => valueFill(level / (levels.length - 1), levels, CALENDAR).color.image),
    fills,
    edge: tokens.split,
    range: [fills[0], ...fills],
    label: tokens.muted,
    hover: tokens.text,
    tooltip: (count: number, date: Date) =>
      `<div style="${frame}"><b>${pluralize(count, 'contribution')}</b> on ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div>`,
  };
};
