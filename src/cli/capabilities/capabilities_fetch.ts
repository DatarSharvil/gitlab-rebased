import { gql } from 'graphql-request';

/**
 * One document per field, because GitLab's validator caps `errors` at five — measured identical
 * on seven instances — and the five it keeps are the first five. A document naming six absent
 * fields reports the sixth as present, so the CLI would send a query the instance rejects. A
 * document naming one field has no count to cap.
 *
 * Each resolves to nothing on an instance that has the field: `first: 0` returns an empty page,
 * and no group has the empty path.
 */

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
