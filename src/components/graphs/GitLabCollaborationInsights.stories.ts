import type { Meta, StoryObj } from "@storybook/vue3";
import type { z } from "zod";
import authoredMergeRequests from "../../../tmp/authored_merge_requests.json";
import reviewedMergeRequests from "../../../tmp/reviewed_merge_requests.json";
import userDetails from "../../../tmp/user_details.json";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import type { userDetailsOutputSchema } from "../../node/user_info/user_details_etl";
import GitLabCollaborationInsights from "./GitLabCollaborationInsights.vue";

const meta = {
    title: "Graphs/GitLabCollaborationInsights",
    component: GitLabCollaborationInsights,
    tags: ["autodocs"],
    argTypes: {
        currentUser: {
            control: "text",
            description: "The username of the current user",
        },
    },
} satisfies Meta<typeof GitLabCollaborationInsights>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        currentUser: "michaelangeloio",
        authoredMergeRequests: authoredMergeRequests as unknown as z.infer<typeof mergeRequestsSchema>,
        reviewedMergeRequests: reviewedMergeRequests as unknown as z.infer<typeof mergeRequestsSchema>,
        userDetails: userDetails as unknown as z.infer<typeof userDetailsOutputSchema>,
    },
};

export const WithDifferentUser: Story = {
    args: {
        currentUser: "different_user",
        authoredMergeRequests: authoredMergeRequests as unknown as z.infer<typeof mergeRequestsSchema>,
        reviewedMergeRequests: reviewedMergeRequests as unknown as z.infer<typeof mergeRequestsSchema>,
        userDetails: userDetails as unknown as z.infer<typeof userDetailsOutputSchema>,
    },
};
