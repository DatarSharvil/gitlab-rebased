import type { EChartsOption } from 'echarts';
import { computed, type Ref, ref, shallowRef } from 'vue';
import { spanSeconds } from '~/shared/recordSpan';
import { foreground, legend, toolbox } from '../components/charts';
import { averageCycleTimeTooltip, cycleTimeTooltip } from '../components/tooltip';
import type { EpicBuckets, IssueBuckets, MergeRequestBuckets } from '../projections/population';

/** The cycle-time panel, drawn once over issues and epics and once over merge requests. */

export type CycleTimeUnit = 'days' | 'weeks' | 'months';

/** One record that left the flow: when it left, how long it took, and what the panel says about it. */
export type CycleTimePoint<Meta> = { date: Date; cycleTime: number; metadata: Meta };

export type CycleTimeAverage<Meta> = { date: Date; cycleTime: number; items: CycleTimePoint<Meta>[] };

export type CycleTimeSelection<Meta> =
  | { type: 'individual'; data: CycleTimePoint<Meta>; seriesIndex: number; dataPointIndex: number }
  | {
      type: 'average';
      data: { date: Date; average: number; items: CycleTimePoint<Meta>[] };
      seriesIndex: number;
      dataPointIndex: number;
    };

const secondsPer: Record<CycleTimeUnit, number> = {
  days: 60 * 60 * 24,
  weeks: 60 * 60 * 24 * 7,
  months: 60 * 60 * 24 * 30,
};

/**
 * `recordSpan`'s span in the unit the reader picked, or `null` where that rule says there is none.
 * GitLab has records closed before they were created, and this panel used to plot the distance
 * between the two timestamps instead: a positive dot for a span nobody achieved, on a chart the
 * page's other figures had already left the same record out of. Bad data is withheld here too.
 */
export const cycleTimeIn = (unit: CycleTimeUnit, createdAt: string, endedAt?: string | null): number | null => {
  const seconds = spanSeconds(createdAt, endedAt);

  return seconds === null ? null : seconds / secondsPer[unit];
};

/** What both panels read off every record, whichever bucket it came from. */
type Timed = { createdAt: string };
/** What only a public record carries, and only the public arm of a projection is handed. */
type Listed = { title: string; webUrl: string };

/** What the merge request panel reads off one record, one type per bucket. */
type Merged = Timed & { mergedAt?: string | null };
type PublicCycleTimeMergeRequest = Merged &
  Listed & {
    private: false;
    projectName: string;
    authorUsername: string;
    reviewerUsernames: string[];
    labels?: string[] | null;
  };
type PrivateCycleTimeMergeRequest = Merged & { private: true };
export type CycleTimeMergeRequest = PublicCycleTimeMergeRequest | PrivateCycleTimeMergeRequest;

/** The family in the pair shape it arrives as, projected to exactly that reading. */
export type CycleTimeMergeRequests = MergeRequestBuckets<PublicCycleTimeMergeRequest, PrivateCycleTimeMergeRequest>;

export type MergeRequestCycleTimeMetadata = {
  title: string;
  url?: string;
  createdAt: string;
  mergedAt: string;
  state: string;
  isPrivate: boolean;
  projectName?: string;
  authorUsername?: string;
  reviewerUsernames?: string[];
  labels?: string[] | null;
};

/**
 * One dot per merged record, in date order. A record `cycleTimeIn` gives no span for contributes
 * no dot, and that is the only reason one goes missing here: a record merged in the instant it
 * opened has a span of zero, which every other figure on the page counts, so it plots on the axis.
 */
export const mergeRequestCycleTimePoints = (
  mergeRequests: CycleTimeMergeRequest[],
  unit: CycleTimeUnit,
): CycleTimePoint<MergeRequestCycleTimeMetadata>[] =>
  mergeRequests
    .flatMap((item) => {
      const cycleTime = cycleTimeIn(unit, item.createdAt, item.mergedAt);
      if (cycleTime === null) {
        return [];
      }

      return [
        {
          date: new Date(item.mergedAt ?? ''),
          cycleTime,
          metadata: {
            title: item.private ? 'Private MR' : item.title,
            url: item.private ? undefined : item.webUrl,
            createdAt: new Date(item.createdAt).toLocaleDateString(),
            mergedAt: new Date(item.mergedAt ?? '').toLocaleDateString(),
            state: 'merged',
            isPrivate: item.private,
            ...(item.private
              ? {}
              : {
                  projectName: item.projectName,
                  authorUsername: item.authorUsername,
                  reviewerUsernames: item.reviewerUsernames,
                  labels: item.labels,
                }),
          },
        },
      ];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());

type Closed = Timed & { closedAt: string | null; state: string };
/** The two fields an issue carries and an epic does not, which is how the reading tells them apart. */
type IssueOnly = { weight: number | null; hasEpic: boolean };

/** What the issue-and-epic panel reads off one record: one type per bucket of each family. */
type PublicCycleTimeIssue = Closed & IssueOnly & Listed & { private: false; projectName: string };
type PrivateCycleTimeIssue = Closed & IssueOnly & { private: true };
type PublicCycleTimeEpic = Closed & Listed & { private: false };
type PrivateCycleTimeEpic = Closed & { private: true };

export type CycleTimeItem = PublicCycleTimeIssue | PrivateCycleTimeIssue | PublicCycleTimeEpic | PrivateCycleTimeEpic;

export type CycleTimeIssues = IssueBuckets<PublicCycleTimeIssue, PrivateCycleTimeIssue>;
export type CycleTimeEpics = EpicBuckets<PublicCycleTimeEpic, PrivateCycleTimeEpic>;

export type ItemCycleTimeMetadata = {
  title: string;
  url?: string;
  createdAt: string;
  closedAt: string;
  state: string;
  isPrivate: boolean;
  weight?: number | null;
  projectName?: string;
  hasEpic?: boolean;
};

/** The same, per closed issue or epic. */
export const itemCycleTimePoints = (
  items: CycleTimeItem[],
  unit: CycleTimeUnit,
): CycleTimePoint<ItemCycleTimeMetadata>[] =>
  items
    .flatMap((item) => {
      const cycleTime = cycleTimeIn(unit, item.createdAt, item.closedAt);
      if (cycleTime === null) {
        return [];
      }

      return [
        {
          date: new Date(item.closedAt ?? ''),
          cycleTime,
          metadata: {
            title: item.private ? 'Private Item' : item.title,
            url: item.private ? undefined : item.webUrl,
            createdAt: new Date(item.createdAt).toLocaleDateString(),
            closedAt: new Date(item.closedAt ?? '').toLocaleDateString(),
            state: item.state,
            isPrivate: item.private,
            ...('hasEpic' in item
              ? { weight: item.weight, projectName: item.private ? undefined : item.projectName, hasEpic: item.hasEpic }
              : {}),
          },
        },
      ];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());

const MOVING_AVERAGE_WINDOW = 7;

/**
 * The trailing mean of the last seven points, carrying the window itself so a click on the line
 * can list what went into it. The first six average the shorter run that exists rather than
 * withholding a point, which would leave the line starting to the right of the dots.
 */
export const movingAverages = <Meta>(points: CycleTimePoint<Meta>[]): CycleTimeAverage<Meta>[] =>
  points.map((point, index) => {
    const window = points.slice(Math.max(0, index - MOVING_AVERAGE_WINDOW + 1), index + 1);
    return {
      date: point.date,
      cycleTime: window.reduce((sum, item) => sum + item.cycleTime, 0) / window.length,
      items: window,
    };
  });

/**
 * The point nearest a moment on the time axis. Ties keep the earlier point, so a selection does
 * not flip between redraws on a rounding difference in the pixel conversion.
 */
export const nearestPointIndex = <Meta>(points: CycleTimePoint<Meta>[], time: number): number | undefined =>
  points.length
    ? points.reduce(
        (nearest, point, index) =>
          Math.abs(point.date.getTime() - time) < Math.abs(points[nearest].date.getTime() - time) ? index : nearest,
        0,
      )
    : undefined;

/**
 * What a click selected. echarts hit-tests symbols and the average line draws none, so a click on
 * the line arrives with its series and no index; `resolveIndex` reads one off where it landed. The
 * two series are built from the same array, so one index addresses both.
 */
export const selectionFor = <Meta>({
  points,
  averages,
  seriesIndex,
  dataIndex,
  resolveIndex,
}: {
  points: CycleTimePoint<Meta>[];
  averages: CycleTimeAverage<Meta>[];
  seriesIndex?: number;
  dataIndex?: number;
  resolveIndex: () => number | undefined;
}): CycleTimeSelection<Meta> | null => {
  if (seriesIndex === undefined) {
    return null;
  }

  const index = dataIndex === undefined || dataIndex < 0 ? resolveIndex() : dataIndex;
  if (index === undefined) {
    return null;
  }

  if (seriesIndex === 0) {
    return { type: 'individual', data: points[index], seriesIndex, dataPointIndex: index };
  }

  const average = averages[index];
  return {
    type: 'average',
    data: { date: average.date, average: average.cycleTime, items: average.items },
    seriesIndex,
    dataPointIndex: index,
  };
};

/** What the two panels do not share: their colours, and what they call a date and a dot. */
export type CycleTimeChrome = {
  /** The scatter colour, then the average line's. */
  palette: [string, string];
  /** The moment plotted on the x axis — when the record left the flow. */
  dateAxisName: string;
  /** What one dot is, in the reader's words. */
  individualSeriesName: string;
};

export const cycleTimeChartOption = <Meta extends { title: string }>({
  points,
  averages,
  chrome,
  unit,
  isDark,
  showLabels,
}: {
  points: CycleTimePoint<Meta>[];
  averages: CycleTimeAverage<Meta>[];
  chrome: CycleTimeChrome;
  unit: CycleTimeUnit;
  isDark: boolean;
  showLabels: boolean;
}): EChartsOption => {
  const foreColour = foreground('chrome', isDark);
  const plot = (series: { date: Date; cycleTime: number }[]) =>
    series.map((item) => [item.date.getTime(), Number(item.cycleTime.toFixed(1))]);
  const label = { show: showLabels, position: 'top' as const, color: foreColour };

  return {
    color: chrome.palette,
    textStyle: { color: foreColour },
    toolbox: toolbox({ colour: foreColour, zoomAxis: 'x' }),
    // `inside` is wheel zoom and drag pan on the plot area; `slider` is the visible range handle.
    dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 32 }],
    tooltip: {
      trigger: 'item',
      // The tooltip functions bring their own shell, so echarts must not draw a second one around it.
      backgroundColor: 'transparent',
      borderWidth: 0,
      padding: 0,
      formatter: (params) => {
        const { seriesIndex, dataIndex } = Array.isArray(params) ? params[0] : params;
        if (seriesIndex === 0) {
          const point = points[dataIndex];
          return cycleTimeTooltip({
            title: point.metadata.title,
            cycleTime: point.cycleTime,
            timeUnit: unit,
            isDark,
          });
        }

        return averageCycleTimeTooltip({ average: averages[dataIndex].cycleTime, timeUnit: unit, isDark });
      },
    },
    legend: legend({ colour: foreColour }),
    // `containLabel` reserves room for the tick labels but not the rotated axis name, which lands
    // at a negative x and is clipped on a percentage margin.
    grid: { left: 50, right: '4%', bottom: '20%', top: '8%', containLabel: true },
    xAxis: {
      type: 'time',
      name: chrome.dateAxisName,
      nameLocation: 'middle',
      nameGap: 28,
      axisLabel: { color: foreColour },
    },
    yAxis: {
      type: 'value',
      name: `Cycle Time (${unit})`,
      nameLocation: 'middle',
      nameGap: 40,
      axisLabel: { color: foreColour },
    },
    series: [
      {
        name: chrome.individualSeriesName,
        type: 'scatter',
        // Above the line, which is hit-testable, so a point under it still selects the point.
        z: 3,
        data: plot(points),
        label,
      },
      {
        name: '7-day Moving Average',
        type: 'line',
        showSymbol: false,
        // The line draws no symbols and echarts hit-tests symbols, so without this a click on it
        // raises nothing. It reports the series and no index — see `selectionFor`. Not
        // `triggerLineEvent`, which is the same switch under the name echarts deprecated.
        triggerEvent: 'line',
        data: plot(averages),
        label,
      },
    ],
  };
};

/**
 * The one method the selection needs from the echarts instance behind the chart's template ref.
 * A component annotates its `useTemplateRef` with this: inferring the ref from the template makes
 * the chart option depend on itself, because the template is where the option is bound.
 */
export type PixelReader = { convertFromPixel: (finder: { seriesIndex: number }, pixel: number[]) => number[] };

/**
 * The panel's state and everything derived from it. `collect` maps the caller's own records to
 * points; it is re-run whenever the unit changes, so it reads the unit rather than closing over one.
 */
export const useCycleTimeChart = <Meta extends { title: string }>({
  collect,
  chrome,
  isDark,
  chart,
}: {
  collect: (unit: CycleTimeUnit) => CycleTimePoint<Meta>[];
  chrome: CycleTimeChrome;
  isDark: Readonly<Ref<boolean>>;
  chart: Readonly<Ref<PixelReader | null>>;
}) => {
  const timeUnit = ref<CycleTimeUnit>('days');
  const showDataLabels = ref(false);
  // Replaced wholesale on every click and never edited in place, so there is nothing for deep
  // reactivity to catch — and a shallow ref keeps the `Date` inside a `Date`.
  const selectedItem = shallowRef<CycleTimeSelection<Meta> | null>(null);

  const points = computed(() => collect(timeUnit.value));
  const averages = computed(() => movingAverages(points.value));

  const selectPoint = ({
    seriesIndex,
    dataIndex,
    event,
  }: Partial<{ seriesIndex: number; dataIndex: number; event: { offsetX: number; offsetY: number } }>) => {
    const selection = selectionFor({
      points: points.value,
      averages: averages.value,
      seriesIndex,
      dataIndex,
      resolveIndex: () => {
        if (!event || !chart.value) {
          return undefined;
        }
        const [time] = chart.value.convertFromPixel({ seriesIndex: 0 }, [event.offsetX, event.offsetY]);
        return nearestPointIndex(points.value, time);
      },
    });

    if (selection) {
      selectedItem.value = selection;
    }
  };

  const longestCycleTime = computed(() => points.value.reduce((max, item) => Math.max(max, item.cycleTime), 0));

  return {
    timeUnit,
    showDataLabels,
    selectedItem,
    selectPoint,
    longestCycleTime,
    longestCycleTimeItem: computed(() => points.value.find((item) => item.cycleTime === longestCycleTime.value)),
    // sort() mutates, and this array is shared with every other computed reading the points.
    shortestCycleTimeItem: computed(() => [...points.value].sort((a, b) => a.cycleTime - b.cycleTime)[0]),
    chartOption: computed(() =>
      cycleTimeChartOption({
        points: points.value,
        averages: averages.value,
        chrome,
        unit: timeUnit.value,
        isDark: isDark.value,
        showLabels: showDataLabels.value,
      }),
    ),
  };
};
