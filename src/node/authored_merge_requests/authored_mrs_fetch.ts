import { gql } from "graphql-request";
import type { MergeRequest } from "../merge_request/merge_request_fetch";
import { mergeRequestDetailsFragment } from "../merge_request/merge_request_fetch";

interface GitLabAuthoredMRs {
    user: {
        authoredMergeRequests: {
            nodes: MergeRequest[];
        };
    };
}

const query = gql`
    ${mergeRequestDetailsFragment}

    query ($username: String!, $startDate: Time!, $endDate: Time!) {
        user(username: $username) {
            authoredMergeRequests(mergedAfter: $startDate, mergedBefore: $endDate) {
                nodes {
                    ...MergeRequestDetails
                }
            }
        }
    }
`;

export type { GitLabAuthoredMRs, MergeRequest };
export { query };
