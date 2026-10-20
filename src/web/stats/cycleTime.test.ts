import { afterEach, describe, expect, it } from 'vitest';
import { effectScope, shallowRef } from 'vue';
import { chartColors } from '../components/charts';
import {
  type CycleTimeItem,
  type CycleTimeMergeRequest,
  type CycleTimePoint,
  type CycleTimeUnit,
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

  it('reports no cycle time for an item that has not closed', () => {
    expect(cycleTimeIn('days', created, null)).toBeNull();
    expect(cycleTimeIn('days', created, undefined)).toBeNull();
    expect(cycleTimeIn('days', created, '')).toBeNull();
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

  it('names a private record without reaching for content it does not carry', () => {
    const [point] = mergeRequestCycleTimePoints(
      [{ private: true, createdAt: '2024-01-01T00:00:00Z', mergedAt: '2024-01-03T00:00:00Z' }],
      'days',
    );

    expect(point.cycleTime).toBe(2);
    expect(point.metadata).toMatchObject({ title: 'Private merge request', url: undefined, isPrivate: true });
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
    expect(
      itemCycleTimePoints([closedIssue(), closedIssue({ closedAt: null })], 'days').map((p) => p.cycleTime),
    ).toStrictEqual([2]);
  });

  it('carries the weight, project and epic an issue is described by', () => {
    const [point] = itemCycleTimePoints([closedIssue()], 'days');

    expect(point.metadata).toMatchObject({ state: 'closed', weight: 3, hasEpic: true, projectName: 'a project' });
  });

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
    expect(point.metadata).toMatchObject({ title: 'Private item', url: undefined, projectName: undefined, weight: 3 });
  });
});

describe('movingAverages', () => {
  const run = (...cycleTimes: number[]) => movingAverages(cycleTimes.map((value, index) => point(index + 1, value)));

  it('averages the shorter run that exists before the window is full', () => {
    expect(run(2, 4, 6).map((average) => average.cycleTime)).toStrictEqual([2, 3, 4]);
  });

  it('drops the oldest point once the window is full', () => {
    const averages = run(70, 0, 0, 0, 0, 0, 0, 7);

    expect(averages[6].cycleTime).toBe(10);
    expect(averages[7].cycleTime).toBe(1);
  });

  it('carries the window it averaged, so the detail panel can list it', () => {
    expect(run(1, 2, 3)[2].items.map((item) => item.cycleTime)).toStrictEqual([1, 2, 3]);
  });
});

describe('nearestPointIndex', () => {
  const points = [point(1, 0), point(10, 0), point(20, 0)];

  it('picks the point the click landed closest to', () => {
    expect(nearestPointIndex(points, Date.UTC(2024, 0, 12))).toBe(1);
    expect(nearestPointIndex(points, Date.UTC(2024, 0, 19))).toBe(2);
  });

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

describe('useCycleTimeChart', () => {
  const scopes: ReturnType<typeof effectScope>[] = [];

  afterEach(() => {
    for (const scope of scopes.splice(0)) scope.stop();
  });

  const chartOf = (collect: (unit: CycleTimeUnit) => CycleTimePoint<{ title: string }>[], reader?: PixelReader) => {
    const scope = effectScope();
    scopes.push(scope);
    const chart = scope.run(() =>
      useCycleTimeChart({
        collect,
        chrome: { palette: () => ['', ''], dateAxisName: 'Merged', individualSeriesName: 'Merge request' },
        colors: shallowRef(chartColors({ getPropertyValue: () => '' })),
        chart: shallowRef(reader ?? null),
      }),
    );
    if (!chart) throw new Error('the scope refused to run');
    return chart;
  };

  it('collects the points again in the unit the reader picks', () => {
    const chart = chartOf((unit) => [point(1, unit === 'days' ? 14 : 2)]);

    expect(chart.longestCycleTime.value).toBe(14);

    chart.timeUnit.value = 'weeks';

    expect(chart.longestCycleTime.value).toBe(2);
  });

  it('names the longest and the shortest item', () => {
    const chart = chartOf(() => [point(1, 5), point(2, 1), point(3, 9)]);

    expect(chart.longestCycleTimeItem.value?.metadata.title).toBe('Day 3');
    expect(chart.shortestCycleTimeItem.value?.metadata.title).toBe('Day 2');
  });

  it('selects the point nearest a click on the average line, and keeps it through a click that resolves nothing', () => {
    const chart = chartOf(() => [point(1, 2), point(10, 8)], { convertFromPixel: () => [Date.UTC(2024, 0, 9)] });

    chart.selectPoint({ seriesIndex: 1, event: { offsetX: 0, offsetY: 0 } });
    chart.selectPoint({});

    expect(chart.selectedItem.value).toMatchObject({ type: 'average', dataPointIndex: 1 });
  });
});
