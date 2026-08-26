/**
 * Date windows for the year being reported.
 *
 * Built in UTC deliberately. `new Date(year, month, day)` is local time, and
 * `toISOString()` then converts to UTC — so east of Greenwich every window
 * shifted a day earlier and a 2026 report queried 2025-12-31 through 2026-12-30,
 * missing the last day of the year and including one from the year before. CI
 * runs in UTC so this never showed there, which is what let it survive.
 *
 * `year` is declared `number` but arrives as a string from the CLI, so it is
 * coerced rather than trusted.
 */

const isoDate = (utcMs: number): string => new Date(utcMs).toISOString().split("T")[0];

export function getMonthDateRanges(year: number) {
	const y = Number(year);
	const ranges = [];
	for (let month = 0; month < 12; month++) {
		ranges.push({
			start: isoDate(Date.UTC(y, month, 1)),
			// Day 0 of the next month is the last day of this one.
			end: isoDate(Date.UTC(y, month + 1, 0)),
		});
	}
	return ranges;
}

export function getDayDateRanges(year: number, month: number) {
	const y = Number(year);
	const lastDay = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();

	const ranges = [];
	for (let day = 1; day <= lastDay; day++) {
		const date = isoDate(Date.UTC(y, month, day));
		ranges.push({ start: date, end: date });
	}
	return ranges;
}
