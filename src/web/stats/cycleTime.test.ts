import { describe, expect, it } from 'vitest';
import { type Ref, ref, shallowRef } from 'vue';
import {
  type CycleTimeItem,
  type CycleTimeMergeRequest,
  type CycleTimePoint,
  type CycleTimeUnit,
  cycleTimeChartOption,
  cycleTimeIn,
  itemCycleTimePoints,
  mergeRequestCycleTimePoints,
  movingAverages,
  nearestPointIndex,
  type PixelReader,
  selectionFor,
  useCycleTimeChart,
} from './cycleTime';

const point = (day: number, cycleTime: number): CycleTimePoint<{ title: string }> => ({
  date: new Date(Date.UTC(2024, 0, day)),
  cycleTime,
  metadata: { title: `Day ${day}` },
});

describe('cycleTimeIn', () => {
  const created = '2024-01-01T00:00:00Z';

  it('measures the span from opening to closing in whole and fractional days', () => {
    expect(cycleTimeIn('days', created, '2024-01-04T12:00:00Z')).toBe(3.5);
  });

  it('rescales the same span to the unit the reader picked', () => {
    expect(cycleTimeIn('weeks', created, '2024-01-15T00:00:00Z')).toBe(2);
    expect(cycleTimeIn('months', created, '2024-01-31T00:00:00Z')).toBe(1);
  });

  // The panel plots items that left the flow; one still open has no span to plot.
  it('reports no cycle time for an item that has not closed', () => {
    expect(cycleTimeIn('days', created, null)).toBeNull();
    expect(cycleTimeIn('days', created, undefined)).toBeNull();
    expect(cycleTimeIn('days', created, '')).toBeNull();
  });

  // This panel used to plot the distance instead, which put a dot on the chart for a record the
  // page's other figures had already left out. `recordSpan` is where that rule is stated.
  it('reports no cycle time for a close that predates the opening', () => {
    expect(cycleTimeIn('days', '2024-01-10T00:00:00Z', '2024-01-08T00:00:00Z')).toBeNull();
  });
});

describe('mergeRequestCycleTimePoints', () => {
  const merged = (over: Partial<Extract<CycleTimeMergeRequest, { private: false }>> = {}) => ({
    private: false as const,
    createdAt: '2024-01-01T00:00:00Z',
    mergedAt: '2024-01-03T00:00:00Z',
    title: 'A merge request',
    webUrl: 'https://gitlab.example/mr/1',
    projectName: 'a project',
    authorUsername: 'someone',
    reviewerUsernames: ['reviewer'],
    labels: ['a label'],
    ...over,
  });

  it('plots one dot per merged record, in the unit the reader picked', () => {
    expect(mergeRequestCycleTimePoints([merged()], 'days').map((one) => one.cycleTime)).toStrictEqual([2]);
  });

  it('orders the dots by the date they were merged on', () => {
    const points = mergeRequestCycleTimePoints(
      [merged({ mergedAt: '2024-02-01T00:00:00Z' }), merged({ mergedAt: '2024-01-05T00:00:00Z' })],
      'days',
    );

    expect(points.map((one) => one.date.getTime())).toStrictEqual([Date.UTC(2024, 0, 5), Date.UTC(2024, 1, 1)]);
  });

  it('plots nothing for a record still open, which has no span', () => {
    expect(mergeRequestCycleTimePoints([merged({ mergedAt: null })], 'days')).toStrictEqual([]);
  });

  // Zero is a span, and the page's other figures count it. The chart used to be the one place it
  // went missing, which is the disagreement between panels this is here to keep out.
  it('plots a record merged in the instant it opened on the axis', () => {
    const points = mergeRequestCycleTimePoints([merged({ mergedAt: '2024-01-01T00:00:00Z' })], 'days');

    expect(points.map((one) => one.cycleTime)).toStrictEqual([0]);
  });

  it('carries what the detail panel shows of a public record', () => {
    const [point] = mergeRequestCycleTimePoints([merged()], 'days');

    expect(point.metadata).toMatchObject({
      title: 'A merge request',
      url: 'https://gitlab.example/mr/1',
      isPrivate: false,
      projectName: 'a project',
      authorUsername: 'someone',
      reviewerUsernames: ['reviewer'],
      labels: ['a label'],
    });
  });

  // A private record is a dot on the chart and no more: its span is an aggregate, everything the
  // panel would name it by is content.
  it('names a private record without reaching for content it does not carry', () => {
    const [point] = mergeRequestCycleTimePoints(
      [{ private: true, createdAt: '2024-01-01T00:00:00Z', mergedAt: '2024-01-03T00:00:00Z' }],
      'days',
    );

    expect(point.cycleTime).toBe(2);
    expect(point.metadata).toMatchObject({ title: 'Private MR', url: undefined, isPrivate: true });
    expect(point.metadata).not.toHaveProperty('projectName');
  });
});

describe('itemCycleTimePoints', () => {
  const closedIssue = (over: Partial<Extract<CycleTimeItem, { hasEpic: boolean; private: false }>> = {}) => ({
    private: false as const,
    createdAt: '2024-01-01T00:00:00Z',
    closedAt: '2024-01-03T00:00:00Z',
    state: 'closed',
    title: 'An issue',
    webUrl: 'https://gitlab.example/issue/1',
    projectName: 'a project',
    weight: 3,
    hasEpic: true,
    ...over,
  });

  it('plots one dot per closed record and none for one still open', () => {
    expect(itemCycleTimePoints([closedIssue(), closedIssue({ closedAt: null })], 'days').map((p) => p.cycleTime)).toStrictEqual([2]); // prettier-ignore
  });

  it('carries the weight, project and epic an issue is described by', () => {
    const [point] = itemCycleTimePoints([closedIssue()], 'days');

    expect(point.metadata).toMatchObject({ state: 'closed', weight: 3, hasEpic: true, projectName: 'a project' });
  });

  // An epic declares neither, so the fields have to stay off its metadata rather than arrive
  // undefined — the panel shows a row for a weight it was handed.
  it('leaves the issue-only fields off an epic', () => {
    const [point] = itemCycleTimePoints(
      [
        {
          private: false,
          createdAt: '2024-01-01T00:00:00Z',
          closedAt: '2024-01-03T00:00:00Z',
          state: 'closed',
          title: 'An epic',
          webUrl: 'https://gitlab.example/epic/1',
        },
      ],
      'days',
    );

    expect(point.metadata).not.toHaveProperty('weight');
    expect(point.metadata).not.toHaveProperty('hasEpic');
  });

  it('withholds the project of a private issue while still counting its span', () => {
    const [point] = itemCycleTimePoints(
      [
        {
          private: true,
          createdAt: '2024-01-01T00:00:00Z',
          closedAt: '2024-01-03T00:00:00Z',
          state: 'closed',
          weight: 3,
          hasEpic: false,
        },
      ],
      'days',
    );

    expect(point.cycleTime).toBe(2);
    expect(point.metadata).toMatchObject({ title: 'Private Item', url: undefined, projectName: undefined, weight: 3 });
  });
});

describe('movingAverages', () => {
  const run = (...cycleTimes: number[]) => movingAverages(cycleTimes.map((value, index) => point(index + 1, value)));

  it('averages the one point there is at the start of the run', () => {
    expect(run(4)[0].cycleTime).toBe(4);
  });

  it('averages the shorter run that exists before the window is full', () => {
    expect(run(2, 4, 6).map((average) => average.cycleTime)).toStrictEqual([2, 3, 4]);
  });

  // Seven is the window, so the eighth point is the first to drop one off the back.
  it('drops the oldest point once the window is full', () => {
    const averages = run(70, 0, 0, 0, 0, 0, 0, 7);

    expect(averages[6].cycleTime).toBe(10);
    expect(averages[7].cycleTime).toBe(1);
  });

  // A click on the average line lists what went into the point, so the window travels with it.
  it('carries the window it averaged, so the detail panel can list it', () => {
    expect(run(1, 2, 3)[2].items.map((item) => item.cycleTime)).toStrictEqual([1, 2, 3]);
  });

  it('plots each average against the date of the point it trails', () => {
    expect(run(1, 2).map((average) => average.date.getTime())).toStrictEqual([
      Date.UTC(2024, 0, 1),
      Date.UTC(2024, 0, 2),
    ]);
  });

  it('has nothing to average for a run with no closed items', () => {
    expect(movingAverages([])).toStrictEqual([]);
  });
});

describe('nearestPointIndex', () => {
  const points = [point(1, 0), point(10, 0), point(20, 0)];

  it('picks the point the click landed closest to', () => {
    expect(nearestPointIndex(points, Date.UTC(2024, 0, 12))).toBe(1);
    expect(nearestPointIndex(points, Date.UTC(2024, 0, 19))).toBe(2);
  });

  it('clamps to the ends rather than reporting nothing for a click past them', () => {
    expect(nearestPointIndex(points, Date.UTC(2023, 0, 1))).toBe(0);
    expect(nearestPointIndex(points, Date.UTC(2025, 0, 1))).toBe(2);
  });

  // Two points equidistant from the click are equally right; picking the later one on every
  // redraw would make the selection depend on rounding in the pixel conversion.
  it('keeps the earlier point when two are equally close', () => {
    expect(nearestPointIndex([point(1, 0), point(3, 0)], Date.UTC(2024, 0, 2))).toBe(0);
  });

  it('reports nothing when there are no points to land on', () => {
    expect(nearestPointIndex([], Date.now())).toBeUndefined();
  });
});

describe('selectionFor', () => {
  const points = [point(1, 2), point(2, 8)];
  const averages = movingAverages(points);
  const never = (): number | undefined => undefined;

  const select = (
    seriesIndex: number | undefined,
    dataIndex: number | undefined,
    resolveIndex: () => number | undefined = never,
  ) => selectionFor({ points, averages, seriesIndex, dataIndex, resolveIndex });

  it('selects the dot a click on the scatter series reports', () => {
    expect(select(0, 1)).toStrictEqual({
      type: 'individual',
      data: points[1],
      seriesIndex: 0,
      dataPointIndex: 1,
    });
  });

  it('selects the window behind the point a click on the average line reports', () => {
    expect(select(1, 1)).toStrictEqual({
      type: 'average',
      data: { date: points[1].date, average: 5, items: points },
      seriesIndex: 1,
      dataPointIndex: 1,
    });
  });

  // echarts hit-tests symbols, and the average line draws none, so a click on it arrives with the
  // series and no index at all.
  it('falls back to the click position when the line reports no index', () => {
    expect(select(1, undefined, () => 0)).toMatchObject({ type: 'average', dataPointIndex: 0 });
    expect(select(1, -1, () => 1)).toMatchObject({ type: 'average', dataPointIndex: 1 });
  });

  it('selects nothing when the click carries no series at all', () => {
    expect(select(undefined, 0)).toBeNull();
  });

  it('selects nothing when the click position resolves to no point either', () => {
    expect(select(1, undefined)).toBeNull();
  });
});

describe('cycleTimeChartOption', () => {
  const points = [point(1, 2), point(2, 8)];
  const option = (overrides: { isDark?: boolean; showLabels?: boolean } = {}) =>
    cycleTimeChartOption({
      points,
      averages: movingAverages(points),
      chrome: {
        palette: ['#3B82F6', '#10B981'],
        dateAxisName: 'Closed Date',
        individualSeriesName: 'Individual Items',
      },
      unit: 'days',
      isDark: false,
      showLabels: false,
      ...overrides,
    });

  // The two tooltip functions bring their own Tailwind shell; echarts drawing a second one behind
  // it puts a box inside a box.
  it('suppresses the shell echarts draws, because the tooltip brings its own', () => {
    expect(option().tooltip).toMatchObject({ backgroundColor: 'transparent', borderWidth: 0, padding: 0 });
  });

  it('names each series for the records the chart was given', () => {
    const series = option().series as { name: string; type: string }[];

    expect(series.map((one) => one.name)).toStrictEqual(['Individual Items', '7-day Moving Average']);
    expect(series.map((one) => one.type)).toStrictEqual(['scatter', 'line']);
  });

  it('takes the two series colours in the order the chart declares them', () => {
    expect(option().color).toStrictEqual(['#3B82F6', '#10B981']);
  });

  it('names the date axis after the moment the records left the flow', () => {
    expect(option().xAxis).toMatchObject({ type: 'time', name: 'Closed Date' });
    expect(option().yAxis).toMatchObject({ name: 'Cycle Time (days)' });
  });

  // A click on the line has to raise something for the detail panel to open, and echarts only
  // hit-tests symbols, of which the line has none.
  it('makes the average line clickable and keeps the dots above it', () => {
    const [scatter, line] = option().series as { z?: number; triggerEvent?: string }[];

    expect(line.triggerEvent).toBe('line');
    expect(scatter.z).toBe(3);
  });

  it('plots each series against the timestamp of its point, rounded to one decimal', () => {
    const [scatter] = option().series as { data: [number, number][] }[];

    expect(scatter.data).toStrictEqual([
      [Date.UTC(2024, 0, 1), 2],
      [Date.UTC(2024, 0, 2), 8],
    ]);
  });

  it('shows the point labels only when the reader has asked for them', () => {
    const shown = (opt: ReturnType<typeof option>) =>
      (opt.series as { label: { show: boolean } }[]).map((s) => s.label.show);

    expect(shown(option({ showLabels: false }))).toStrictEqual([false, false]);
    expect(shown(option({ showLabels: true }))).toStrictEqual([true, true]);
  });

  it('draws its chrome in the foreground the theme calls for', () => {
    expect(option({ isDark: false }).textStyle).toMatchObject({ color: '#1f2937' });
    expect(option({ isDark: true }).textStyle).toMatchObject({ color: '#e5e7eb' });
  });

  it('offers the zoom, restore and download the other analytics charts offer', () => {
    expect(option().toolbox).toMatchObject({
      feature: { dataZoom: { yAxisIndex: 'none' }, restore: {}, saveAsImage: {} },
    });
  });

  it('renders the dot tooltip through the escaping tag, title and all', () => {
    const injected = [{ ...point(1, 2), metadata: { title: '<img src=x onerror=alert(1)>' } }];
    const { formatter } = cycleTimeChartOption({
      points: injected,
      averages: movingAverages(injected),
      chrome: { palette: ['#000', '#fff'], dateAxisName: 'Closed Date', individualSeriesName: 'Items' },
      unit: 'days',
      isDark: false,
      showLabels: false,
    }).tooltip as { formatter: (params: unknown) => string };

    expect(formatter({ seriesIndex: 0, dataIndex: 0 })).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(formatter({ seriesIndex: 0, dataIndex: 0 })).not.toContain('<img');
  });

  it('renders the average tooltip for a hover on the line', () => {
    const { formatter } = option().tooltip as { formatter: (params: unknown) => string };

    expect(formatter([{ seriesIndex: 1, dataIndex: 1 }])).toContain('7-day Average: 5.0 days');
  });
});

describe('useCycleTimeChart', () => {
  const chrome = {
    palette: ['#3B82F6', '#10B981'] as [string, string],
    dateAxisName: 'Closed Date',
    individualSeriesName: 'Individual Items',
  };

  // The panel resolves a click on the line through the chart instance, which exists only in a
  // browser; this stands in for it, reporting whatever moment the test wants the click to land on.
  const chartAt = (time: number) => shallowRef({ convertFromPixel: () => [time, 0] });

  const panel = (
    collect: (unit: CycleTimeUnit) => CycleTimePoint<{ title: string }>[],
    chart: Ref<PixelReader | null> = shallowRef(null),
  ) => useCycleTimeChart({ collect, chrome, isDark: ref(false), chart });

  const twoPoints = () => [point(1, 2), point(2, 8)];

  it('collects its points in the unit the reader has picked, and again when they pick another', () => {
    const units: CycleTimeUnit[] = [];
    const { timeUnit, chartOption } = panel((unit) => {
      units.push(unit);
      return twoPoints();
    });

    expect(chartOption.value.series).toBeDefined();
    timeUnit.value = 'weeks';
    expect(chartOption.value.yAxis).toMatchObject({ name: 'Cycle Time (weeks)' });
    expect(units).toContain('days');
    expect(units).toContain('weeks');
  });

  it('redraws the labels when the reader turns them on', () => {
    const { showDataLabels, chartOption } = panel(twoPoints);

    showDataLabels.value = true;

    expect((chartOption.value.series as { label: { show: boolean } }[])[0].label.show).toBe(true);
  });

  it('selects the dot a click on the scatter series names', () => {
    const { selectedItem, selectPoint } = panel(twoPoints);

    selectPoint({ seriesIndex: 0, dataIndex: 1 });

    expect(selectedItem.value).toMatchObject({ type: 'individual', dataPointIndex: 1 });
  });

  // The wiring this covers: a click on the line reports no index, so the panel converts the pixel
  // it landed on back to a moment and takes the nearest point to it.
  it('reads an index off the click position when the line reports none', () => {
    const { selectedItem, selectPoint } = panel(twoPoints, chartAt(Date.UTC(2024, 0, 2)));

    selectPoint({ seriesIndex: 1, event: { offsetX: 10, offsetY: 10 } });

    expect(selectedItem.value).toMatchObject({ type: 'average', dataPointIndex: 1 });
  });

  it('leaves the open detail panel alone when a click resolves to nothing', () => {
    const { selectedItem, selectPoint } = panel(twoPoints);

    selectPoint({ seriesIndex: 0, dataIndex: 0 });
    selectPoint({ seriesIndex: 1, event: { offsetX: 10, offsetY: 10 } });

    expect(selectedItem.value).toMatchObject({ type: 'individual', dataPointIndex: 0 });
  });

  it('names the longest and shortest cycle times for the prose under the chart', () => {
    const { longestCycleTime, longestCycleTimeItem, shortestCycleTimeItem } = panel(() => [
      point(1, 4),
      point(2, 1),
      point(3, 9),
    ]);

    expect(longestCycleTime.value).toBe(9);
    expect(longestCycleTimeItem.value?.cycleTime).toBe(9);
    expect(shortestCycleTimeItem.value?.cycleTime).toBe(1);
  });

  // The sort behind `shortestCycleTimeItem` runs on a copy; sorting in place would reorder the
  // array every other computed reads, and the chart plots it against a time axis.
  it('leaves the plotted points in date order after reading the shortest off them', () => {
    const { chartOption, shortestCycleTimeItem } = panel(() => [point(1, 4), point(2, 1)]);

    expect(shortestCycleTimeItem.value?.cycleTime).toBe(1);
    expect((chartOption.value.series as { data: [number, number][] }[])[0].data).toStrictEqual([
      [Date.UTC(2024, 0, 1), 4],
      [Date.UTC(2024, 0, 2), 1],
    ]);
  });

  it('has no longest or shortest to name for a run with nothing closed', () => {
    const { longestCycleTime, longestCycleTimeItem, shortestCycleTimeItem } = panel(() => []);

    expect(longestCycleTime.value).toBe(0);
    expect(longestCycleTimeItem.value).toBeUndefined();
    expect(shortestCycleTimeItem.value).toBeUndefined();
  });
});
