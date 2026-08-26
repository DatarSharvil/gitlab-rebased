import { gql } from "graphql-request";
import type { MergeRequest } from "../merge_request/merge_request_fetch";
import { mergeRequestDetailsFragment } from "../merge_request/merge_request_fetch";

interface GitLabAssignedMRs {
    user: {
        assignedMergeRequests: {
            nodes: MergeRequest[];
        };
    };
}

const query = gql`
    ${mergeRequestDetailsFragment}

    query ($username: String!, $startDate: Time!, $endDate: Time!) {
        user(username: $username) {
            assignedMergeRequests(mergedAfter: $startDate, mergedBefore: $endDate) {
                nodes {
                    ...MergeRequestDetails
                }
            }
        }
    }
`;

export type { GitLabAssignedMRs, MergeRequest };
export { query };
