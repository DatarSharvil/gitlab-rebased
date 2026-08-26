import type { Meta, StoryObj } from "@storybook/vue3";
import type { z } from "zod";
import assignedMergeRequests from "../../../tmp/assigned_merge_requests.json";
import authoredMergeRequests from "../../../tmp/authored_merge_requests.json";
import reviewedMergeRequests from "../../../tmp/reviewed_merge_requests.json";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import GitLabDiffAnalytics from "./GitLabDiffAnalytics.vue";

const meta = {
    title: "Graphs/GitLabDiffAnalytics",
    component: GitLabDiffAnalytics,
    tags: ["autodocs"],
} satisfies Meta<typeof GitLabDiffAnalytics>;

export default meta;
type Story = StoryObj<typeof meta>;
type MergeRequestType = z.infer<typeof mergeRequestsSchema>;

const mockMergeRequests: MergeRequestType = {
    publicMergeRequests: [
        {
            mrType: "Authored" as const,
            mrId: "gid://gitlab/MergeRequest/1",
            projectId: "gid://gitlab/Project/1",
            projectFullPath: "group/project-1",
            projectName: "Project 1",
            private: false,
            createdAt: "2023-01-01T00:00:00Z",
            mergedAt: "2023-01-02T00:00:00Z",
            reviewDurationSeconds: 86400,
            totalLinesAdded: 210,
            totalLinesDeleted: 80,
            fileTypeCounts: [
                { extension: ".ts", count: 5 },
                { extension: ".vue", count: 3 },
                { extension: ".js", count: 2 },
            ],
            commentCounts: [{ author: "user1", numberOfComments: 3 }],
            commitCounts: [{ author: "user1", numberOfCommits: 2 }],
            pipelineCount: 3,
            jobCount: 15,
            pipelineDuration: 1200,
            pipelineCoverage: 85,
            jobDuration: 3600,
            jobStatusCounts: [
                { status: "SUCCESS", count: 10 },
                { status: "FAILED", count: 2 },
                { status: "SKIPPED", count: 2 },
                { status: "MANUAL", count: 1 },
            ],
            iid: "1",
            title: "Feature: Add new component",
            webUrl: "https://gitlab.com/project/merge_requests/1",
            state: "merged",
            authorUsername: "user1",
            reviewerUsernames: ["user2"],
            labels: ["feature"],
            diffStats: [
                { path: "src/components/Feature.ts", additions: 100, deletions: 50 },
                { path: "src/components/Feature.vue", additions: 80, deletions: 20 },
                { path: "src/utils/helper.js", additions: 30, deletions: 10 },
            ],
            id: "",
        },
    ],
    privateMergeRequests: [
        {
            mrType: "Authored" as const,
            mrId: "gid://gitlab/MergeRequest/2",
            projectId: "gid://gitlab/Project/2",
            private: true,
            createdAt: "2023-03-01T00:00:00Z",
            mergedAt: "2023-03-02T00:00:00Z",
            reviewDurationSeconds: 43200,
            totalLinesAdded: 50,
            totalLinesDeleted: 25,
            fileTypeCounts: [
                { extension: ".rb", count: 3 },
                { extension: ".yml", count: 1 },
            ],
            commentCounts: [{ author: "user1", numberOfComments: 2 }],
            commitCounts: [{ author: "user1", numberOfCommits: 1 }],
            pipelineCount: 2,
            jobCount: 10,
            pipelineDuration: 900,
            pipelineCoverage: 90,
            jobDuration: 1800,
            jobStatusCounts: [
                { status: "SUCCESS", count: 8 },
                { status: "FAILED", count: 1 },
                { status: "CANCELED", count: 1 },
            ],
        },
    ],
};

export const Default: Story = {
    args: {
        assignedMRs: {
            ...mockMergeRequests,
            publicMergeRequests: mockMergeRequests.publicMergeRequests.map((mr) => ({
                ...mr,
                mrType: "Assigned" as const,
            })),
            privateMergeRequests: mockMergeRequests.privateMergeRequests.map((mr) => ({
                ...mr,
                mrType: "Assigned" as const,
            })),
        },
        authoredMRs: mockMergeRequests,
        reviewedMRs: {
            ...mockMergeRequests,
            publicMergeRequests: mockMergeRequests.publicMergeRequests.map((mr) => ({
                ...mr,
                mrType: "Reviewed" as const,
            })),
            privateMergeRequests: mockMergeRequests.privateMergeRequests.map((mr) => ({
                ...mr,
                mrType: "Reviewed" as const,
            })),
        },
    },
};

export const DiverseFileTypes: Story = {
    args: {
        assignedMRs: {
            publicMergeRequests: [
                {
                    ...mockMergeRequests.publicMergeRequests[0],
                    mrType: "Assigned" as const,
                    fileTypeCounts: [
                        { extension: ".ts", count: 10 },
                        { extension: ".vue", count: 8 },
                        { extension: ".js", count: 6 },
                        { extension: ".py", count: 5 },
                        { extension: ".rb", count: 4 },
                        { extension: ".go", count: 3 },
                        { extension: ".java", count: 3 },
                        { extension: ".php", count: 2 },
                        { extension: ".css", count: 2 },
                        { extension: ".html", count: 1 },
                    ],
                    diffStats: [
                        { path: "src/components/Feature.ts", additions: 200, deletions: 100 },
                        { path: "src/components/Feature.vue", additions: 160, deletions: 40 },
                        { path: "src/utils/helper.js", additions: 120, deletions: 30 },
                        { path: "backend/api/views.py", additions: 100, deletions: 50 },
                        { path: "lib/service.rb", additions: 80, deletions: 40 },
                        { path: "pkg/server/main.go", additions: 60, deletions: 30 },
                        { path: "service/Handler.java", additions: 60, deletions: 30 },
                        { path: "web/index.php", additions: 40, deletions: 20 },
                        { path: "styles/main.css", additions: 40, deletions: 20 },
                        { path: "public/index.html", additions: 20, deletions: 10 },
                    ],
                },
            ],
            privateMergeRequests: [],
        },
        authoredMRs: mockMergeRequests,
        reviewedMRs: {
            ...mockMergeRequests,
            publicMergeRequests: mockMergeRequests.publicMergeRequests.map((mr) => ({
                ...mr,
                mrType: "Reviewed" as const,
            })),
            privateMergeRequests: mockMergeRequests.privateMergeRequests.map((mr) => ({
                ...mr,
                mrType: "Reviewed" as const,
            })),
        },
    },
};

export const EmptyState: Story = {
    args: {
        assignedMRs: { publicMergeRequests: [], privateMergeRequests: [] },
        authoredMRs: { publicMergeRequests: [], privateMergeRequests: [] },
        reviewedMRs: { publicMergeRequests: [], privateMergeRequests: [] },
    },
};

export const RealData: Story = {
    args: {
        assignedMRs: assignedMergeRequests as MergeRequestType,
        authoredMRs: authoredMergeRequests as MergeRequestType,
        reviewedMRs: reviewedMergeRequests as MergeRequestType,
    },
};
