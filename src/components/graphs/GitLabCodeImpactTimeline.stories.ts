import type { Meta, StoryObj } from "@storybook/vue3";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import GitLabCodeImpactTimeline from "./GitLabCodeImpactTimeline.vue";

type MergeRequest = z.infer<typeof mergeRequestsSchema>["publicMergeRequests"][number];

const meta = {
    title: "Graphs/GitLabCodeImpactTimeline",
    component: GitLabCodeImpactTimeline,
    tags: ["autodocs"],
    argTypes: {
        authoredMergeRequests: { control: "object" },
        reviewedMergeRequests: { control: "object" },
        assignedMergeRequests: { control: "object" },
    },
} satisfies Meta<typeof GitLabCodeImpactTimeline>;

export default meta;
type Story = StoryObj<typeof meta>;

const generateMockMR = (date: string, added: number, deleted: number, milestone?: string): MergeRequest => ({
    mrType: "Authored",
    mrId: `mock-${date}`,
    projectId: "1",
    private: false,
    createdAt: date,
    mergedAt: date,
    id: `mock-${date}`,
    iid: "1",
    title: "Mock MR",
    webUrl: "https://gitlab.com/mock",
    state: "merged",
    projectName: "Mock Project",
    projectFullPath: "mock/project",
    authorUsername: "mock-user",
    reviewerUsernames: [],
    totalLinesAdded: added,
    totalLinesDeleted: deleted,
    diffStats: [{ path: "mock.ts", additions: added, deletions: deleted }],
    milestone,
    reviewDurationSeconds: 3600,
    fileTypeCounts: [{ extension: "ts", count: 1 }],
    commentCounts: [{ author: "mock-user", numberOfComments: 1 }],
    commitCounts: [{ author: "mock-user", numberOfCommits: 1 }],
    pipelineCount: 1,
    pipelineDuration: 300,
    pipelineCoverage: 85.5,
    jobCount: 2,
    jobDuration: 600,
    jobStatusCounts: [{ status: "success", count: 2 }],
    labels: ["feature"],
});

export const DailyActivity: Story = {
    args: {
        authoredMergeRequests: {
            privateMergeRequests: [
                generateMockMR("2024-01-01T00:00:00Z", 100, 50),
                generateMockMR("2024-01-02T00:00:00Z", 200, 30),
                generateMockMR("2024-01-03T00:00:00Z", 150, 80),
                generateMockMR("2024-01-04T00:00:00Z", 300, 100),
                generateMockMR("2024-01-05T00:00:00Z", 120, 60),
            ],
            publicMergeRequests: [],
        },
        reviewedMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: [],
        },
        assignedMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: [],
        },
    },
};

export const HighActivity: Story = {
    args: {
        authoredMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: [
                generateMockMR("2024-01-01T00:00:00Z", 500, 200),
                generateMockMR("2024-01-01T00:00:00Z", 300, 150),
                generateMockMR("2024-01-02T00:00:00Z", 800, 400),
                generateMockMR("2024-01-02T00:00:00Z", 600, 300),
                generateMockMR("2024-01-03T00:00:00Z", 1000, 500),
            ],
        },
        reviewedMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: [],
        },
        assignedMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: [],
        },
    },
};

export const WithMilestones: Story = {
    args: {
        authoredMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: [
                generateMockMR("2024-01-01T00:00:00Z", 300, 100, "1.0"),
                generateMockMR("2024-01-02T00:00:00Z", 200, 80, "1.0"),
                generateMockMR("2024-01-03T00:00:00Z", 500, 200, "2.0"),
                generateMockMR("2024-01-04T00:00:00Z", 400, 150, "2.0"),
                generateMockMR("2024-01-05T00:00:00Z", 800, 300, "3.0"),
                generateMockMR("2024-01-06T00:00:00Z", 100, 50), // No milestone
            ],
        },
        reviewedMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: [],
        },
        assignedMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: [],
        },
    },
};
