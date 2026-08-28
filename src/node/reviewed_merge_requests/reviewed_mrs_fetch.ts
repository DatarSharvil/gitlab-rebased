import { gql } from 'graphql-request';
import { mergeRequestDetailsFragment } from '../merge_request/merge_request_fetch';

const query = gql`
  ${mergeRequestDetailsFragment}

  query ReviewedMergeRequests($username: String!, $startDate: Time!, $endDate: Time!, $after: String) {
    user(username: $username) {
      reviewRequestedMergeRequests(mergedAfter: $startDate, mergedBefore: $endDate, first: 100, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          ...MergeRequestDetails
        }
      }
    }
  }
`;

export { query };
