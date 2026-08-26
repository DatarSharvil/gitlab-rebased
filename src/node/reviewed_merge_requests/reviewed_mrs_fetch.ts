import { gql } from "graphql-request";
import type { MergeRequest } from "../merge_request/merge_request_fetch";
import { mergeRequestDetailsFragment } from "../merge_request/merge_request_fetch";

interface GitLabReviewedMRs {
    user: {
        reviewRequestedMergeRequests: {
            nodes: MergeRequest[];
        };
    };
}

const query = gql`
    ${mergeRequestDetailsFragment}

    query ($username: String!, $startDate: Time!, $endDate: Time!) {
        user(username: $username) {
            reviewRequestedMergeRequests(mergedAfter: $startDate, mergedBefore: $endDate) {
                nodes {
                    ...MergeRequestDetails
                }
            }
        }
    }
`;

export type { GitLabReviewedMRs, MergeRequest };
export { query };
