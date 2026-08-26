import type { Meta, StoryObj } from "@storybook/vue3";
import type { z } from "zod";
import userDetails from "../../../tmp/user_details.json";
import type { userDetailsOutputSchema } from "../../node/user_info/user_details_etl";
import GitLabSocialNetwork from "./GitLabSocialNetwork.vue";
import { generateMockEpic, generateMockIssue } from "./testing/utils";

const meta = {
    title: "Graphs/GitLabSocialNetwork",
    component: GitLabSocialNetwork,
    tags: ["autodocs"],
    argTypes: {
        currentUser: {
            control: "text",
            description: "The username of the current user to filter out from the stats",
        },
    },
} satisfies Meta<typeof GitLabSocialNetwork>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        instanceUrl: "https://gitlab.com",
        epics: {
            publicEpics: [
                generateMockEpic("2024-01-01T00:00:00Z", 100, 50),
                generateMockEpic("2024-01-02T00:00:00Z", 200, 30),
                generateMockEpic("2024-01-03T00:00:00Z", 150, 80),
                generateMockEpic("2024-01-04T00:00:00Z", 300, 100),
            ],
            privateEpics: [generateMockEpic("2024-01-05T00:00:00Z", 120, 60)],
        },
        issues: {
            publicIssues: [
                generateMockIssue("2024-01-01T00:00:00Z", 100, 50),
                generateMockIssue("2024-01-02T00:00:00Z", 200, 30),
                generateMockIssue("2024-01-03T00:00:00Z", 150, 80),
                generateMockIssue("2024-01-04T00:00:00Z", 300, 100),
            ],
            privateIssues: [generateMockIssue("2024-01-05T00:00:00Z", 120, 60)],
        },
        currentUser: "michaelangeloio",
        assignedMergeRequests: {
            publicMergeRequests: [],
            privateMergeRequests: [],
        },
        authoredMergeRequests: {
            publicMergeRequests: [],
            privateMergeRequests: [],
        },
        reviewedMergeRequests: {
            publicMergeRequests: [],
            privateMergeRequests: [],
        },
        userDetails: userDetails as unknown as z.infer<typeof userDetailsOutputSchema>,
    },
};

export const MergeRequestsOnly: Story = {
    args: {
        instanceUrl: "https://gitlab.com",
        currentUser: "michaelangeloio",
        assignedMergeRequests: {
            publicMergeRequests: [],
            privateMergeRequests: [],
        },
        authoredMergeRequests: {
            publicMergeRequests: [],
            privateMergeRequests: [],
        },
        reviewedMergeRequests: {
            publicMergeRequests: [],
            privateMergeRequests: [],
        },
        epics: {
            publicEpics: [],
            privateEpics: [],
        },
        issues: {
            publicIssues: [],
            privateIssues: [],
        },
        userDetails: userDetails as unknown as z.infer<typeof userDetailsOutputSchema>,
    },
    play: async ({ canvasElement }) => {
        const select = canvasElement.querySelector("select") as HTMLSelectElement;
        if (select) {
            select.value = "merge_requests";
            select.dispatchEvent(new Event("change"));
        }
    },
};

export const TopAuthors: Story = {
    args: {
        currentUser: "michaelangeloio",
        instanceUrl: "https://gitlab.com",
        epics: {
            publicEpics: [],
            privateEpics: [],
        },
        issues: {
            publicIssues: [],
            privateIssues: [],
        },
        assignedMergeRequests: {
            publicMergeRequests: [],
            privateMergeRequests: [],
        },
        authoredMergeRequests: {
            publicMergeRequests: [],
            privateMergeRequests: [],
        },
        reviewedMergeRequests: {
            publicMergeRequests: [],
            privateMergeRequests: [],
        },
        userDetails: userDetails as unknown as z.infer<typeof userDetailsOutputSchema>,
    },
    play: async ({ canvasElement }) => {
        const selects = canvasElement.querySelectorAll("select");
        const activitySelect = selects[1] as HTMLSelectElement;
        if (activitySelect) {
            activitySelect.value = "authored";
            activitySelect.dispatchEvent(new Event("change"));
        }
    },
};
