import { gql } from 'graphql-request';

interface LinkedIssuesResponse {
  project: {
    issue: {
      id: string;
      linkedWorkItems: {
        nodes: Array<{
          linkType: string;
          workItem: {
            id: string;
            workItemType: {
              name: string;
            };
          };
        }>;
      };
    } | null;
  } | null;
}

interface LinkedIssuesQuery {
  fullPath: string;
  iid: string;
}

export const query = gql`
  query LinkedIssues($fullPath: ID!, $iid: String!) {
    project(fullPath: $fullPath) {
      issue(iid: $iid) {
        id
        linkedWorkItems {
          nodes {
            linkType
            workItem {
              id
              workItemType {
                name
              }
            }
          }
        }
      }
    }
  }
`;

export type { LinkedIssuesQuery, LinkedIssuesResponse };
