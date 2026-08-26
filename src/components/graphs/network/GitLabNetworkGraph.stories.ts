import { faker } from "@faker-js/faker";
import { userEvent, within } from "@storybook/test";
import type { Meta, StoryObj } from "@storybook/vue3";
import networkGraphData from "../../../../tmp/network_graph.json";
import type { Epic, Issue, MergeRequest } from "../../../shared/GitLabNetworkSchema";
import GitLabNetworkGraph from "./GitLabNetworkGraph.vue";
import { computeGraphData } from "./graph";

const meta = {
    title: "Graphs/Network/GitLabNetworkGraph",
    component: GitLabNetworkGraph,
    tags: ["autodocs"],
    parameters: {
        layout: "centered",
        backgrounds: {
            default: "light",
            values: [
                { name: "light", value: "#ffffff" },
                { name: "dark", value: "#1F1F3D" },
            ],
        },
    },
    decorators: [
        (_, context) => ({
            template: `
        <div :class="{'dark': context.globals.theme === 'dark'}" class="h-[1000px] w-[1000px] p-4">
          <div class="h-full w-full bg-white dark:bg-gray-800">
            <story/>
          </div>
        </div>
      `,
            setup() {
                return { context };
            },
        }),
    ],
    argTypes: {
        computedGraphData: {
            control: "object",
            description: "Computed graph data",
        },
    },
} satisfies Meta<typeof GitLabNetworkGraph>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        isDark: false,
        computedGraphData: computeGraphData({
            epics: [
                {
                    id: "1",
                    title: "Epic 1",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "1",
                },
                {
                    id: "2",
                    title: "Epic 2",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "2",
                },
            ],
            issues: [
                {
                    issueType: ["Authored"],
                    id: "1",
                    title: "Issue 1",
                    epicId: "1",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "1",
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "2",
                    title: "Issue 2",
                    epicId: "1",
                    issueType: ["Authored"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    isPrivate: faker.datatype.boolean(),
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "2",
                },
                {
                    id: "3",
                    title: "Issue 3",
                    epicId: "2",
                    issueType: ["Authored"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "3",
                    isPrivate: faker.datatype.boolean(),
                },
            ],
            mergeRequests: [
                {
                    id: "1",
                    title: "MR 1",
                    issueIds: ["1"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    authorUsername: "michaelangeloio",
                    reviewerUsernames: ["elwyn-gitlab", "seth-gitlab", "some-other-user"],
                    mrType: ["Reviewed", "Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "2",
                    title: "MR 2",
                    issueIds: ["1", "2"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: "michaelangeloio",
                    reviewerUsernames: ["elwyn-gitlab", "seth-gitlab", "some-other-user"],
                    mrType: ["Reviewed", "Authored"],
                },
                {
                    id: "3",
                    title: "MR 3",
                    issueIds: ["3"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    projectGroupId: "gid://gitlab/Group/1",
                    projectGroupFullPath: "gitlab-org/gitlab",
                    authorUsername: "michaelangeloio",
                    reviewerUsernames: ["elwyn-gitlab", "seth-gitlab", "some-other-user"],
                    mrType: ["Reviewed", "Authored"],
                },
            ],
        }),
    },
};

export const WithContextMenu: Story = {
    args: Default.args,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        // Find a node and right click it
        const node = canvas.getByText("Epic 1");
        await userEvent.pointer({
            keys: "[MouseRight]",
            target: node,
        });
    },
};

export const Complex: Story = {
    args: {
        isDark: false,
        computedGraphData: computeGraphData({
            epics: [
                {
                    id: "1",
                    title: "Feature Epic",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "1",
                },
                {
                    id: "2",
                    title: "Bug Fixes",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "2",
                },
                {
                    id: "3",
                    title: "Documentation",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "3",
                },
            ],
            issues: [
                {
                    id: "1",
                    title: "Implement Login",
                    epicId: "1",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    isPrivate: faker.datatype.boolean(),
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "1",
                    issueType: ["Authored"],
                },
                {
                    id: "2",
                    title: "Add Dashboard",
                    epicId: "1",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    isPrivate: faker.datatype.boolean(),
                    issueType: ["Authored"],
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "2",
                },
                {
                    id: "3",
                    title: "Fix Memory Leak",
                    epicId: "2",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    isPrivate: faker.datatype.boolean(),
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "3",
                    issueType: ["Authored"],
                },
                {
                    id: "4",
                    title: "Update Docs",
                    epicId: "3",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "4",
                    issueType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "5",
                    title: "Performance Issues",
                    epicId: "2",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "5",
                    issueType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
            ],
            mergeRequests: [
                {
                    id: "1",
                    title: "Login UI",
                    issueIds: ["1"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: "michaelangeloio",
                    reviewerUsernames: ["elwyn-gitlab", "seth-gitlab", "some-other-user"],
                    mrType: ["Reviewed", "Authored"],
                },
                {
                    id: "2",
                    title: "Auth Backend",
                    issueIds: ["1"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: "michaelangeloio",
                    reviewerUsernames: ["elwyn-gitlab", "seth-gitlab", "some-other-user"],
                    mrType: ["Reviewed", "Authored"],
                },
                {
                    id: "3",
                    title: "Dashboard Components",
                    issueIds: ["2"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: "michaelangeloio",
                    reviewerUsernames: ["elwyn-gitlab", "seth-gitlab", "some-other-user"],
                    mrType: ["Reviewed", "Authored"],
                },
                {
                    id: "4",
                    title: "Memory Fix",
                    issueIds: ["3"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: "michaelangeloio",
                    reviewerUsernames: ["elwyn-gitlab", "seth-gitlab", "some-other-user"],
                    mrType: ["Reviewed", "Authored"],
                },
                {
                    id: "5",
                    title: "Doc Updates",
                    issueIds: ["4"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: "michaelangeloio",
                    reviewerUsernames: ["elwyn-gitlab", "seth-gitlab", "some-other-user"],
                    mrType: ["Reviewed", "Authored"],
                },
                {
                    id: "6",
                    title: "Optimization",
                    issueIds: ["5"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: "michaelangeloio",
                    reviewerUsernames: ["elwyn-gitlab", "seth-gitlab", "some-other-user"],
                    mrType: ["Reviewed", "Authored"],
                },
                {
                    id: "7",
                    title: "Cross-Issue Fix",
                    issueIds: ["3", "5"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: "michaelangeloio",
                    reviewerUsernames: ["elwyn-gitlab", "seth-gitlab", "some-other-user"],
                    mrType: ["Reviewed", "Authored"],
                },
            ],
        }),
    },
};

const numEpics = 10;
const numIssues = 100;
const numMergeRequests = 200;

export const UltraComplex: Story = {
    args: {
        isDark: false,
        computedGraphData: computeGraphData({
            epics: Array.from({ length: numEpics }, (_, i) => ({
                id: `e${i + 1}`,
                title: faker.company.catchPhrase(),
                webUrl: faker.internet.url(),
                isDirectlyRelatedToUser: true,
                epicType: ["Authored"],
                isPrivate: faker.datatype.boolean(),
                iid: `${i + 1}`,
            })),
            issues: Array.from({ length: numIssues }, (_, i) => ({
                id: `i${i + 1}`,
                title: faker.hacker.phrase(),
                epicId: `e${Math.min(numEpics, Math.ceil(Math.random() ** 2 * numEpics))}`,
                webUrl: faker.internet.url(),
                isDirectlyRelatedToUser: true,
                issueType: ["Authored"],
                isPrivate: faker.datatype.boolean(),
                projectGid: "gid://gitlab/Project/1",
                projectFullPath: "gitlab-org/gitlab",
                projectName: "GitLab",

                iid: `${i + 1}`,
            })),
            mergeRequests: Array.from({ length: numMergeRequests }, (_, i) => {
                const numLinkedIssues = Math.random() < 0.8 ? 1 : 2;
                return {
                    id: `mr${i + 1}`,
                    title: `${faker.git.commitMessage()}`,
                    issueIds: Array.from(
                        { length: numLinkedIssues },
                        () => `i${faker.number.int({ min: 1, max: numIssues })}`,
                    ),
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                };
            }),
        }),
    },
};

export const WithEpicHierarchy: Story = {
    args: {
        isDark: false,
        computedGraphData: computeGraphData({
            epics: [
                {
                    id: "1",
                    title: "Parent Epic",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "1",
                },
                {
                    id: "2",
                    title: "Child Epic 1",
                    parentId: "1",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "2",
                },
                {
                    id: "3",
                    title: "Child Epic 2",
                    parentId: "1",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "3",
                },
                {
                    id: "4",
                    title: "Grandchild Epic",
                    parentId: "2",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "1",
                },
            ],
            issues: [
                {
                    id: "1",
                    title: "Parent Epic Issue",
                    epicId: "1",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    isPrivate: faker.datatype.boolean(),
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "1",
                    issueType: ["Authored"],
                },
                {
                    id: "2",
                    title: "Child Epic 1 Issue",
                    epicId: "2",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "1",
                    issueType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "3",
                    title: "Child Epic 2 Issue",
                    epicId: "3",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "1",
                    issueType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "4",
                    title: "Grandchild Epic Issue",
                    epicId: "4",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "1",
                    issueType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
            ],
            mergeRequests: [
                {
                    id: "1",
                    title: "MR 1",
                    issueIds: ["1"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "2",
                    title: "MR 2",
                    issueIds: ["2", "3"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "3",
                    title: "MR 3",
                    issueIds: ["4"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
            ],
        }),
    },
};

export const WithLinkedIssues: Story = {
    args: {
        isDark: false,
        computedGraphData: computeGraphData({
            epics: [
                {
                    id: "1",
                    title: "Feature Epic",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "1",
                },
                {
                    id: "2",
                    title: "Bug Fixes",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "2",
                },
            ],
            issues: [
                {
                    id: "1",
                    title: "Frontend Bug",
                    epicId: "2",
                    linkedIssueIds: ["2", "3"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "1",
                    issueType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "2",
                    title: "Backend Bug",
                    epicId: "2",
                    linkedIssueIds: ["1", "3"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "2",
                    issueType: ["Assigned"],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "3",
                    title: "API Bug",
                    epicId: "2",
                    linkedIssueIds: ["1", "2"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "3",
                    issueType: ["Assigned"],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "4",
                    title: "New Feature",
                    epicId: "1",
                    linkedIssueIds: ["5"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "4",
                    issueType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "5",
                    title: "Related Feature",
                    epicId: "1",
                    linkedIssueIds: ["4"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "5",
                    issueType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
            ],
            mergeRequests: [
                {
                    id: "1",
                    title: "Fix Frontend",
                    issueIds: ["1"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "2",
                    title: "Fix Backend",
                    issueIds: ["2"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "3",
                    title: "Fix API",
                    issueIds: ["3"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "4",
                    title: "Combined Fix",
                    issueIds: ["1", "2", "3"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "5",
                    title: "Feature Implementation",
                    issueIds: ["4", "5"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
            ],
        }),
    },
};

export const ComplexWithRelationships: Story = {
    args: {
        isDark: false,
        computedGraphData: computeGraphData({
            epics: [
                {
                    id: "1",
                    title: "Main Initiative",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    epicType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                    iid: "1",
                },
                {
                    id: "2",
                    title: "Frontend Work",
                    parentId: "1",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    isPrivate: faker.datatype.boolean(),
                    epicType: ["Assigned"],
                    iid: "2",
                },
                {
                    id: "3",
                    title: "Backend Work",
                    parentId: "1",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    isPrivate: faker.datatype.boolean(),
                    epicType: ["Assigned"],
                    iid: "3",
                },
                {
                    id: "4",
                    title: "UI Components",
                    parentId: "2",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    isPrivate: faker.datatype.boolean(),
                    epicType: ["Assigned"],
                    iid: "4",
                },
                {
                    id: "5",
                    title: "API Development",
                    parentId: "3",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    isPrivate: faker.datatype.boolean(),
                    epicType: ["Assigned"],
                    iid: "5",
                },
            ],
            issues: [
                {
                    id: "1",
                    issueType: ["Authored"],
                    title: "Design System",
                    epicId: "4",
                    linkedIssueIds: ["2", "3"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "1",
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "2",
                    issueType: ["Assigned"],
                    title: "Component Library",
                    epicId: "4",
                    linkedIssueIds: ["1"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "2",
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "3",
                    issueType: ["Assigned"],
                    title: "Theme Implementation",
                    epicId: "4",
                    linkedIssueIds: ["1"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "3",
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "4",
                    title: "API Endpoints",
                    issueType: ["Assigned"],
                    epicId: "5",
                    linkedIssueIds: ["5", "6"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "4",
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "5",
                    title: "Database Schema",
                    issueType: ["Authored", "Assigned"],
                    epicId: "5",
                    linkedIssueIds: ["4"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "4",
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "6",
                    title: "Authentication",
                    issueType: ["Authored", "Assigned"],
                    epicId: "5",
                    linkedIssueIds: ["4"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "5",
                    isPrivate: faker.datatype.boolean(),
                },
            ],
            mergeRequests: [
                {
                    id: "1",
                    title: "Design System Base",
                    issueIds: ["1"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "2",
                    title: "Component Library Setup",
                    issueIds: ["2"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "3",
                    title: "Theme Implementation",
                    issueIds: ["3"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "4",
                    title: "API Base Implementation",
                    issueIds: ["4"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                },
                {
                    id: "5",
                    title: "Database Setup",
                    issueIds: ["5"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                },
                {
                    id: "6",
                    title: "Auth Implementation",
                    issueIds: ["6"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "7",
                    title: "Frontend Integration",
                    issueIds: ["1", "2", "3"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    isPrivate: faker.datatype.boolean(),
                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                },
                {
                    id: "8",
                    title: "Backend Integration",
                    issueIds: ["4", "5", "6"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: [
                        ...Array.from({ length: Math.floor(Math.random() * 3) + 1 }, () =>
                            faker.helpers.arrayElement(["Reviewed", "Authored"]),
                        ),
                    ],
                    isPrivate: faker.datatype.boolean(),
                },
            ],
        }),
    },
};

export const isDirectlyRelatedToUser: Story = {
    args: {
        isDark: false,
        computedGraphData: computeGraphData({
            epics: [
                {
                    id: "1",
                    title: "Main Initiative",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    isPrivate: faker.datatype.boolean(),
                    epicType: ["Authored"],
                    iid: "1",
                },
            ],
            issues: [
                {
                    issueType: ["Authored"],
                    epicId: "1",
                    id: "1",
                    title: "Main Initiative",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "1",
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    issueType: ["Assigned"],
                    epicId: "1",
                    id: "2",
                    title: "Main Initiative",
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: false,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",
                    iid: "2",
                    isPrivate: faker.datatype.boolean(),
                },
            ],
            mergeRequests: [
                {
                    id: "1",
                    title: "Main Initiative",
                    issueIds: ["1"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: true,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
                {
                    id: "2",
                    title: "Main Initiative",
                    issueIds: ["1"],
                    webUrl: faker.internet.url(),
                    isDirectlyRelatedToUser: false,
                    projectGid: "gid://gitlab/Project/1",
                    projectFullPath: "gitlab-org/gitlab",
                    projectName: "GitLab",

                    authorUsername: faker.person.fullName(),
                    reviewerUsernames: [
                        ...Array.from({ length: Math.floor(Math.random() * 5) + 1 }, () => faker.person.fullName()),
                    ],
                    mrType: ["Authored"],
                    isPrivate: faker.datatype.boolean(),
                },
            ],
        }),
    },
};

export const LoadDataFromNetworkGraphJson: Story = {
    args: {
        isDark: false,
        computedGraphData: computeGraphData({
            // biome-ignore lint/suspicious/noExplicitAny: <explanation>
            epics: (networkGraphData as any).epics as Epic[],
            // biome-ignore lint/suspicious/noExplicitAny: <explanation>
            issues: (networkGraphData as any).issues as Issue[],
            // biome-ignore lint/suspicious/noExplicitAny: <explanation>
            mergeRequests: (networkGraphData as any).mergeRequests as MergeRequest[],
        }),
    },
};
