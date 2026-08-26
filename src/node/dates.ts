const isoDate = (utcMs: number): string => new Date(utcMs).toISOString().split("T")[0];

export function getMonthDateRanges(year: number) {
    const y = Number(year);
    const ranges = [];
    for (let month = 0; month < 12; month++) {
        ranges.push({
            start: isoDate(Date.UTC(y, month, 1)),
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
