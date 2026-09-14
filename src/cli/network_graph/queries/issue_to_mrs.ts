import { gql } from 'graphql-request';
import type { Bounded } from '../../truncation';

interface IssueToMRsResponse {
  project: {
    issue: {
      id: string;
      title: string;
      webUrl: string;
      confidential: boolean;
      relatedMergeRequests: Bounded<{
        id: string;
        title: string;
        webUrl: string;
        author: {
          username: string;
        };
        reviewers: Bounded<{ username: string }>;
        project: {
          id: string;
          name: string;
          fullPath: string;
          visibility: 'public' | 'private';
          group?: {
            id: string;
            fullPath: string;
            visibility: 'public' | 'private';
          };
        };
      }>;
    } | null;
  } | null;
}

interface IssueToMRsQuery {
  fullPath: string;
  iid: string;
}

export const query = gql`
  query IssueToMRs($fullPath: ID!, $iid: String!) {
    project(fullPath: $fullPath) {
      issue(iid: $iid) {
        id
        title
        webUrl
        confidential
        relatedMergeRequests(first: 100) {
          pageInfo {
            hasNextPage
          }
          nodes {
            id
            title
            webUrl
            author {
              username
            }
            reviewers(first: 100) {
              pageInfo {
                hasNextPage
              }
              nodes {
                username
              }
            }
            project {
              id
              fullPath
              visibility
              name
              group {
                id
                fullPath
                visibility
              }
            }
          }
        }
      }
    }
  }
`;

export type { IssueToMRsQuery, IssueToMRsResponse };
