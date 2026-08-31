import { gql } from 'graphql-request';
import type { RunCapabilities } from '../../shared/capabilities';
import { mergeRequestDetailsFragment } from '../merge_request/merge_request_fetch';

const query = (capabilities: RunCapabilities): string => gql`
  ${mergeRequestDetailsFragment(capabilities)}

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
