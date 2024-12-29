export function getMonthDateRanges(year: number) {
	const ranges = [];
	for (let month = 0; month < 12; month++) {
		const start = new Date(year, month, 1);
		const end = new Date(year, month + 1, 0);
		ranges.push({
			start: start.toISOString().split("T")[0],
			end: end.toISOString().split("T")[0],
		});
	}
	return ranges;
}

export function getDayDateRanges(year: number, month: number) {
	const ranges = [];
	const lastDay = new Date(year, month + 1, 0).getDate();
	
	for (let day = 1; day <= lastDay; day++) {
		const date = new Date(year, month, day);
		ranges.push({
			start: date.toISOString().split("T")[0],
			end: date.toISOString().split("T")[0],
		});
	}
	return ranges;
}
