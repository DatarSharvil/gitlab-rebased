import type { Meta, StoryObj } from "@storybook/vue3";
import type { z } from "zod";
import assignedMergeRequests from "../../../tmp/assigned_merge_requests.json";
import authoredMergeRequests from "../../../tmp/authored_merge_requests.json";
import reviewedMergeRequests from "../../../tmp/reviewed_merge_requests.json";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import GitLabCIStats from "./GitLabCIStats.vue";

const meta = {
    title: "Stats/GitLabCIStats",
    component: GitLabCIStats,
    tags: ["autodocs"],
} satisfies Meta<typeof GitLabCIStats>;

export default meta;
type Story = StoryObj<typeof meta>;

type MergeRequestType = z.infer<typeof mergeRequestsSchema>;

const mockMergeRequests: MergeRequestType = {
    publicMergeRequests: [
        {
            mrType: "Authored" as const,
            mrId: "gid://gitlab/MergeRequest/1",
            projectId: "gid://gitlab/Project/1",
            private: false,
            createdAt: "2024-01-01T00:00:00Z",
            mergedAt: "2024-01-02T00:00:00Z",
            reviewDurationSeconds: 86400,
            totalLinesAdded: 100,
            totalLinesDeleted: 50,
            fileTypeCounts: [
                { extension: ".ts", count: 2 },
                { extension: ".vue", count: 1 },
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
            id: "1",
            iid: "1",
            title: "Feature: Add new component",
            webUrl: "https://gitlab.com/project/merge_requests/1",
            state: "merged",
            projectName: "Project 1",
            projectFullPath: "group/project-1",
            authorUsername: "user1",
            reviewerUsernames: ["user2"],
            labels: ["feature"],
            diffStats: [{ additions: 100, deletions: 50, path: "src/component.ts" }],
        },
    ],
    privateMergeRequests: [
        {
            mrType: "Authored" as const,
            mrId: "gid://gitlab/MergeRequest/2",
            projectId: "gid://gitlab/Project/2",
            private: true,
            createdAt: "2024-01-03T00:00:00Z",
            mergedAt: "2024-01-04T00:00:00Z",
            reviewDurationSeconds: 43200,
            totalLinesAdded: 50,
            totalLinesDeleted: 25,
            fileTypeCounts: [{ extension: ".ts", count: 1 }],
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
        currentUser: "michaelangeloio",
        instanceUrl: "https://gitlab.com",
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

export const WithoutPrivateMRs: Story = {
    args: {
        currentUser: "michaelangeloio",
        instanceUrl: "https://gitlab.com",
        assignedMRs: {
            ...mockMergeRequests,
            privateMergeRequests: [],
            publicMergeRequests: mockMergeRequests.publicMergeRequests.map((mr) => ({
                ...mr,
                mrType: "Assigned" as const,
            })),
        },
        authoredMRs: {
            ...mockMergeRequests,
            privateMergeRequests: [],
        },
        reviewedMRs: {
            ...mockMergeRequests,
            privateMergeRequests: [],
            publicMergeRequests: mockMergeRequests.publicMergeRequests.map((mr) => ({
                ...mr,
                mrType: "Reviewed" as const,
            })),
        },
    },
};

export const EmptyState: Story = {
    args: {
        currentUser: "michaelangeloio",
        instanceUrl: "https://gitlab.com",
        assignedMRs: { publicMergeRequests: [], privateMergeRequests: [] },
        authoredMRs: { publicMergeRequests: [], privateMergeRequests: [] },
        reviewedMRs: { publicMergeRequests: [], privateMergeRequests: [] },
    },
};

export const UsingJson: Story = {
    args: {
        currentUser: "michaelangeloio",
        instanceUrl: "https://gitlab.com",
        assignedMRs: {
            privateMergeRequests: assignedMergeRequests.privateMergeRequests as z.infer<
                typeof mergeRequestsSchema.shape.privateMergeRequests
            >,
            publicMergeRequests: assignedMergeRequests.publicMergeRequests as z.infer<
                typeof mergeRequestsSchema.shape.publicMergeRequests
            >,
        },
        authoredMRs: {
            privateMergeRequests: authoredMergeRequests.privateMergeRequests as z.infer<
                typeof mergeRequestsSchema.shape.privateMergeRequests
            >,
            publicMergeRequests: authoredMergeRequests.publicMergeRequests as z.infer<
                typeof mergeRequestsSchema.shape.publicMergeRequests
            >,
        },
        reviewedMRs: {
            privateMergeRequests: reviewedMergeRequests.privateMergeRequests as z.infer<
                typeof mergeRequestsSchema.shape.privateMergeRequests
            >,
            publicMergeRequests: reviewedMergeRequests.publicMergeRequests as z.infer<
                typeof mergeRequestsSchema.shape.publicMergeRequests
            >,
        },
    },
};
