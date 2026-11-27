import { describe, expect, it } from 'vitest';
import { chartTheme } from '../../components/charts';
import { calendarLook, contributionLevel, textureId } from './contributionLevels';

const dark = chartTheme('dark', (tile) => tile);
const light = chartTheme('light', (tile) => tile);

describe('contributionLevel', () => {
  it.each([
    [1, 1],
    [9, 1],
    [10, 2],
    [19, 2],
    [20, 3],
    [29, 3],
    [30, 4],
    [250, 4],
  ])('shades a day of %i contributions at level %i, as GitLab’s calendar does', (count, level) => {
    expect(contributionLevel(count)).toBe(level);
  });
});

describe('calendarLook', () => {
  it('shades the four levels in orange alone, from beside the dark surface to far from it', () => {
    expect(calendarLook(dark).legend).toEqual(['rgba(220,219,217,0.12)', '#5d220d', '#b34013', '#e95f21', '#fada9c']);
  });

  it('runs the same orange the other way on the light surface, so a quiet day still sits nearest it', () => {
    expect(calendarLook(light).legend).toEqual(['rgba(24,23,29,0.10)', '#fada9c', '#e95f21', '#b34013', '#5d220d']);
  });

  it('draws a day without data like a day without contributions, so the legend’s Less covers both', () => {
    const { fills, range } = calendarLook(dark);
    expect(range).toEqual([fills[0], ...fills]);
  });

  it('leaves a quiet day empty inside a hairline edge, and fills a busier one with its level’s texture', () => {
    expect(calendarLook(dark).edge).toBe('rgba(220,219,217,0.12)');
    expect(calendarLook(dark).fills).toEqual([
      'transparent',
      ...[0, 1, 2, 3].map((level) => `url(#${textureId(level)})`),
    ]);
  });

  it('labels months and days in the chart’s muted text and rings a hovered day in its text colour', () => {
    expect(calendarLook(dark)).toMatchObject({ label: '#8a8888', hover: '#dcdbd9' });
    expect(calendarLook(light)).toMatchObject({ label: '#646163', hover: '#28272d' });
  });

  it('textures each level in the gallery’s calendar weave, a busier day denser and in a louder orange', () => {
    const { textures, legend } = calendarLook(dark);
    expect(textures.map(({ color }) => color)).toEqual(legend.slice(1));
    expect(textures.map(({ preset, cell }) => [preset, cell])).toEqual(Array(4).fill(['bayer4', 1]));
    expect(textures.map(({ density }) => density)).toEqual([0.187, 0.238, 0.289, 0.34]);
  });

  it('frames a day’s tooltip as every other chart frames its own, on the surface’s tooltip colour', () => {
    const tip = calendarLook(dark).tooltip(3, new Date('2026-01-05T00:00:00'));
    expect(tip).toContain('background:#28272d;border:1px solid #3a383d;color:#dcdbd9;font-size:12px');
    expect(tip).toContain('border-radius:8px');
    expect(tip).toContain('<b>3 contributions</b> on Jan 5, 2026');
  });
});
