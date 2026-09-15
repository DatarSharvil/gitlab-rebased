import { gql } from 'graphql-request';

/** One document per field: GitLab's validator keeps the first five `errors`, measured alike on seven instances. */

export const issueWeightProbe = gql`
  query ProbeIssueWeight($username: String!) {
    issues(authorUsername: $username, first: 0) {
      nodes {
        weight
      }
    }
  }
`;

export const issueEpicProbe = gql`
  query ProbeIssueEpic($username: String!) {
    issues(authorUsername: $username, first: 0) {
      nodes {
        epic {
          id
        }
      }
    }
  }
`;

export const issueBlockingProbe = gql`
  query ProbeIssueBlocking($username: String!) {
    issues(authorUsername: $username, first: 0) {
      nodes {
        blockedByIssues {
          nodes {
            id
          }
        }
      }
    }
  }
`;

export const issueLinkedWorkItemsProbe = gql`
  query ProbeIssueLinkedWorkItems($username: String!) {
    issues(authorUsername: $username, first: 0) {
      nodes {
        linkedWorkItems {
          nodes {
            linkType
          }
        }
      }
    }
  }
`;

export const groupEpicProbe = gql`
  query ProbeGroupEpic {
    group(fullPath: "") {
      epic(iid: "1") {
        id
      }
    }
  }
`;
