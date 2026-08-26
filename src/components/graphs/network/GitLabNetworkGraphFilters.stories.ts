import { faker } from "@faker-js/faker";
import type { Meta, StoryObj } from "@storybook/vue3";
import networkGraphData from "../../../../tmp/network_graph.json";
import type { Epic, Issue, MergeRequest } from "../../../shared/GitLabNetworkSchema";
import GitLabNetworkGraphFilters from "./GitLabNetworkGraphFilters.vue";

const meta = {
    title: "Graphs/Network/GitLabNetworkGraphFilters",
    component: GitLabNetworkGraphFilters,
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
        epics: {
            control: "object",
            description: "Array of Epic objects",
        },
        issues: {
            control: "object",
            description: "Array of Issue objects",
        },
        mergeRequests: {
            control: "object",
            description: "Array of MergeRequest objects",
        },
    },
} satisfies Meta<typeof GitLabNetworkGraphFilters>;

export default meta;
type Story = StoryObj<typeof meta>;

const numEpics = 10;
const numIssues = 100;
const numMergeRequests = 2000;

const randomIssueType = () => {
    return faker.helpers.arrayElement(["Authored", "Assigned", "NA"]);
};

export const Default: Story = {
    args: {
        gitlabYear: "2024",
        epics: Array.from({ length: numEpics }, (_, i) => ({
            id: `e${i + 1}`,
            title: faker.company.catchPhrase(),
            webUrl: faker.internet.url(),
            isDirectlyRelatedToUser: true,
            confidential: false,
            groupVisibility: "public",
            isPrivate: faker.datatype.boolean(),
            epicType: ["Authored"],
            iid: `${i + 1}`,
        })),
        issues: Array.from({ length: numIssues }, (_, i) => ({
            id: `i${i + 1}`,
            title: faker.hacker.phrase(),
            epicId: `e${Math.min(numEpics, Math.ceil(Math.random() ** 2 * numEpics))}`,
            webUrl: faker.internet.url(),
            isDirectlyRelatedToUser: true,
            confidential: false,
            projectGid: "gid://gitlab/Project/1",
            projectFullPath: "gitlab-org/gitlab",
            projectName: "GitLab",
            projectVisibility: "public",
            issueType: [randomIssueType()],
            iid: `${i + 1}`,
            isPrivate: faker.datatype.boolean(),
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
                projectVisibility: "public",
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
    },
};

export const FromNetworkGraphJson: Story = {
    args: {
        // biome-ignore lint/suspicious/noExplicitAny: <explanation>
        epics: (networkGraphData as any).epics as Epic[],
        // biome-ignore lint/suspicious/noExplicitAny: <explanation>
        issues: (networkGraphData as any).issues as Issue[],
        // biome-ignore lint/suspicious/noExplicitAny: <explanation>
        mergeRequests: (networkGraphData as any).mergeRequests as MergeRequest[],
        gitlabYear: "2024",
    },
};
