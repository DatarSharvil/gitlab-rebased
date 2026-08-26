import { describe, expect, it } from "vitest";
import { type ActivitySources, activeDayCount, activityDays, daysInYear } from "./activityDays";

const noMergeRequests = { publicMergeRequests: [], privateMergeRequests: [] };
const noIssues = { publicIssues: [], privateIssues: [] };
const noEpics = { publicEpics: [], privateEpics: [] };

const sources = (overrides: Partial<ActivitySources> = {}): ActivitySources =>
    ({
        authoredMergeRequests: noMergeRequests,
        reviewedMergeRequests: noMergeRequests,
        issues: noIssues,
        epics: noEpics,
        ...overrides,
    }) as unknown as ActivitySources;

const mr = (createdAt: string | null, mergedAt: string | null = null) => ({ createdAt, mergedAt });
const issue = (createdAt: string | null, closedAt: string | null = null) => ({ createdAt, closedAt });

describe("activityDays", () => {
    it("counts the day a merge request was opened and the day it merged", () => {
        const days = activityDays(
            sources({
                authoredMergeRequests: {
                    publicMergeRequests: [mr("2026-03-01T10:00:00Z", "2026-03-04T10:00:00Z")],
                    privateMergeRequests: [],
                    // biome-ignore lint/suspicious/noExplicitAny: partial fixture
                } as any,
            }),
            2026,
        );

        expect([...days.keys()].sort()).toEqual(["2026-03-01", "2026-03-04"]);
    });

    it("counts private work, because a date is an aggregate not content", () => {
        const days = activityDays(
            sources({
                authoredMergeRequests: {
                    publicMergeRequests: [],
                    privateMergeRequests: [mr("2026-05-05T10:00:00Z", "2026-05-05T18:00:00Z")],
                    // biome-ignore lint/suspicious/noExplicitAny: partial fixture
                } as any,
            }),
            2026,
        );

        expect([...days.keys()]).toEqual(["2026-05-05"]);
    });

    it("excludes days outside the reported year", () => {
        const spanning = sources({
            authoredMergeRequests: {
                publicMergeRequests: [mr("2025-12-30T10:00:00Z", "2026-01-05T10:00:00Z")],
                privateMergeRequests: [],
                // biome-ignore lint/suspicious/noExplicitAny: partial fixture
            } as any,
        });

        expect([...activityDays(spanning, 2026).keys()]).toEqual(["2026-01-05"]);
        expect([...activityDays(spanning, 2025).keys()]).toEqual(["2025-12-30"]);
    });

    it("counts a day once however many things happened on it", () => {
        const busy = sources({
            authoredMergeRequests: {
                publicMergeRequests: [mr("2026-06-01T09:00:00Z"), mr("2026-06-01T15:00:00Z")],
                privateMergeRequests: [],
                // biome-ignore lint/suspicious/noExplicitAny: partial fixture
            } as any,
            issues: {
                publicIssues: [issue("2026-06-01T11:00:00Z")],
                privateIssues: [],
                // biome-ignore lint/suspicious/noExplicitAny: partial fixture
            } as any,
        });

        expect(activeDayCount(busy, 2026)).toBe(1);
        expect(activityDays(busy, 2026).get("2026-06-01")).toBe(2 + 2 + 1);
    });

    it("counts issues and epics, not only merge requests", () => {
        const days = activityDays(
            sources({
                issues: {
                    publicIssues: [issue("2026-02-02T10:00:00Z", "2026-02-09T10:00:00Z")],
                    privateIssues: [],
                    // biome-ignore lint/suspicious/noExplicitAny: partial fixture
                } as any,
                epics: {
                    publicEpics: [issue("2026-04-04T10:00:00Z")],
                    privateEpics: [],
                    // biome-ignore lint/suspicious/noExplicitAny: partial fixture
                } as any,
            }),
            2026,
        );

        expect([...days.keys()].sort()).toEqual(["2026-02-02", "2026-02-09", "2026-04-04"]);
    });

    it("tolerates absent epics", () => {
        expect(activeDayCount(sources({ epics: undefined }), 2026)).toBe(0);
    });

    it("accepts the year as the string the pages pass", () => {
        const days = activityDays(
            sources({
                issues: {
                    publicIssues: [issue("2026-07-07T10:00:00Z")],
                    privateIssues: [],
                    // biome-ignore lint/suspicious/noExplicitAny: partial fixture
                } as any,
            }),
            "2026",
        );

        expect([...days.keys()]).toEqual(["2026-07-07"]);
    });
});

describe("daysInYear", () => {
    it("knows about leap years", () => {
        expect(daysInYear(2026)).toBe(365);
        expect(daysInYear(2024)).toBe(366);
        expect(daysInYear(2000)).toBe(366);
        expect(daysInYear(1900)).toBe(365);
    });
});
