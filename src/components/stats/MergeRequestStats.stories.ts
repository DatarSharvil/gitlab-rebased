import type { Meta, StoryObj } from "@storybook/vue3";
import type { z } from "zod";
import type { publicMergeRequestSchema } from "../../node/merge_request/merge_request_etl";
import MergeRequestStats from "./MergeRequestStats.vue";

// Mock data
const mockData = {
    publicMergeRequests: [
        {
            projectHashId: "project-1",
            title: "Feature: Add new dashboard",
            authorUsername: "john.doe",
            webUrl: "https://gitlab.com/project-1/-/merge_requests/1",
            mergedAt: "2024-03-15T10:00:00Z",
            totalLinesAdded: 150,
            totalLinesDeleted: 50,
            reviewDurationSeconds: 3600,
            private: false,
        },
        {
            projectHashId: "project-2",
            title: "Fix: Update dependencies",
            authorUsername: "jane.smith",
            webUrl: "https://gitlab.com/project-2/-/merge_requests/1",
            mergedAt: "2024-03-14T15:30:00Z",
            totalLinesAdded: 20,
            totalLinesDeleted: 15,
            reviewDurationSeconds: 1800,
            private: false,
        },
    ],
    privateMergeRequests: [
        {
            projectHashId: "private-project-1",
            title: "Security: Update authentication",
            authorUsername: "security.team",
            webUrl: "https://gitlab.com/private-project-1/-/merge_requests/1",
            mergedAt: "2024-03-13T09:00:00Z",
            totalLinesAdded: 75,
            totalLinesDeleted: 30,
            reviewDurationSeconds: 7200,
            private: true,
        },
    ],
};

// Mock the JSON import using Vite's virtual module
const meta = {
    title: "Stats/MergeRequestStats",
    component: MergeRequestStats,
    tags: ["autodocs"],
    parameters: {
        layout: "fullscreen",
    },
    decorators: [
        () => ({
            template: '<div class="bg-gray-100 dark:bg-gray-900 min-h-screen"><story/></div>',
        }),
    ],
} satisfies Meta<typeof MergeRequestStats>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    parameters: {
        mockData: mockData,
    },
    args: {
        assignedMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: mockData.publicMergeRequests as unknown as z.infer<typeof publicMergeRequestSchema>[],
        },
        authoredMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: mockData.publicMergeRequests as unknown as z.infer<typeof publicMergeRequestSchema>[],
        },
        reviewedMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: mockData.publicMergeRequests as unknown as z.infer<typeof publicMergeRequestSchema>[],
        },
        currentUser: "michaelangeloio",
        instanceUrl: "https://gitlab.com",
    },
};

export const DarkMode: Story = {
    parameters: {
        backgrounds: { default: "dark" },
        darkMode: true,
        mockData: mockData,
    },
    args: {
        ...Default.args,
        assignedMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: mockData.publicMergeRequests as unknown as z.infer<typeof publicMergeRequestSchema>[],
        },
        authoredMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: mockData.publicMergeRequests as unknown as z.infer<typeof publicMergeRequestSchema>[],
        },
        reviewedMergeRequests: {
            privateMergeRequests: [],
            publicMergeRequests: mockData.publicMergeRequests as unknown as z.infer<typeof publicMergeRequestSchema>[],
        },
    },
};

export const WithPrivateData: Story = {
    parameters: {
        mockData: mockData,
    },
    args: {
        ...Default.args,
        assignedMergeRequests: {
            privateMergeRequests: mockData.privateMergeRequests as unknown as z.infer<
                typeof publicMergeRequestSchema
            >[],
            publicMergeRequests: mockData.publicMergeRequests as unknown as z.infer<typeof publicMergeRequestSchema>[],
        },
    },
};
