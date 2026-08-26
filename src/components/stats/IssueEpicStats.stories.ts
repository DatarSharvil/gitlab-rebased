import type { Meta, StoryObj } from "@storybook/vue3";
import { generateMockEpic, generateMockIssue } from "../graphs/testing/utils";
import IssueEpicStats from "./IssueEpicStats.vue";

const meta = {
    title: "Stats/IssueEpicStats",
    component: IssueEpicStats,
    tags: ["autodocs"],
    args: {
        selectedType: "authored",
        selectedItemType: "issues",
        includePrivate: false,
        filterType: "month",
    },
    argTypes: {
        selectedType: {
            control: "select",
            options: ["authored", "assigned"],
            description: "The type of items to display",
        },
        selectedItemType: {
            control: "select",
            options: ["issues", "epics"],
            description: "Whether to show issues or epics",
        },
        includePrivate: {
            control: "boolean",
            description: "Whether to include private items",
        },
        filterType: {
            control: "select",
            options: ["month", "milestone"],
            description: "The type of filter to apply",
        },
    },
} satisfies Meta<typeof IssueEpicStats>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        issues: {
            privateIssues: [],
            publicIssues: [
                generateMockIssue("2024-01-01", 1, 0),
                generateMockIssue("2024-01-02", 1, 0),
                generateMockIssue("2024-01-03", 1, 0),
            ],
        },
        epics: {
            privateEpics: [],
            publicEpics: [
                generateMockEpic("2024-01-01", 1, 0),
                generateMockEpic("2024-01-02", 1, 0),
                generateMockEpic("2024-01-03", 1, 0),
            ],
        },
        instanceUrl: "https://gitlab.com",
        currentUser: "michaelangeloio",
    },
};

export const WithEpics: Story = {
    args: {
        selectedItemType: "epics",
        ...Default.args,
    },
};

export const WithPrivateItems: Story = {
    args: {
        includePrivate: true,
        ...Default.args,
    },
};

export const FilteredByWeight: Story = {
    args: {
        filterType: "milestone",
        ...Default.args,
    },
};
