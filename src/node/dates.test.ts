import { describe, expect, it } from "vitest";
import { getDayDateRanges, getMonthDateRanges } from "./dates";

const withTimeZone = <T>(tz: string, run: () => T): T => {
    const original = process.env.TZ;
    process.env.TZ = tz;
    try {
        return run();
    } finally {
        if (original === undefined) {
            delete process.env.TZ;
        } else {
            process.env.TZ = original;
        }
    }
};

describe("getDayDateRanges", () => {
    it("covers the calendar month", () => {
        const january = getDayDateRanges(2026, 0);

        expect(january).toHaveLength(31);
        expect(january[0]).toEqual({ start: "2026-01-01", end: "2026-01-01" });
        expect(january[30]).toEqual({ start: "2026-01-31", end: "2026-01-31" });
    });

    it("ends the year on 31 December regardless of the machine's time zone", () => {
        for (const tz of ["UTC", "Europe/Berlin", "Asia/Tokyo", "America/Los_Angeles"]) {
            const december = withTimeZone(tz, () => getDayDateRanges(2026, 11));

            expect(december[december.length - 1], `last day of 2026 in ${tz}`).toEqual({
                start: "2026-12-31",
                end: "2026-12-31",
            });
        }
    });

    it("starts the year on 1 January regardless of the machine's time zone", () => {
        for (const tz of ["UTC", "Europe/Berlin", "Asia/Tokyo", "America/Los_Angeles"]) {
            const january = withTimeZone(tz, () => getDayDateRanges(2026, 0));

            expect(january[0], `first day of 2026 in ${tz}`).toEqual({ start: "2026-01-01", end: "2026-01-01" });
        }
    });

    it("handles a leap February", () => {
        expect(getDayDateRanges(2024, 1)).toHaveLength(29);
        expect(getDayDateRanges(2026, 1)).toHaveLength(28);
    });

    it("tolerates the year arriving as a string, which is what the CLI passes", () => {
        expect(getDayDateRanges("2026" as unknown as number, 0)[0]).toEqual({
            start: "2026-01-01",
            end: "2026-01-01",
        });
    });
});

describe("getMonthDateRanges", () => {
    it("spans each month from first to last day", () => {
        const months = getMonthDateRanges(2026);

        expect(months).toHaveLength(12);
        expect(months[0]).toEqual({ start: "2026-01-01", end: "2026-01-31" });
        expect(months[11]).toEqual({ start: "2026-12-01", end: "2026-12-31" });
    });

    it("spans the year regardless of the machine's time zone", () => {
        for (const tz of ["UTC", "Europe/Berlin", "Asia/Tokyo", "America/Los_Angeles"]) {
            const months = withTimeZone(tz, () => getMonthDateRanges(2026));

            expect(months[0].start, `January start in ${tz}`).toBe("2026-01-01");
            expect(months[11].end, `December end in ${tz}`).toBe("2026-12-31");
        }
    });
});
