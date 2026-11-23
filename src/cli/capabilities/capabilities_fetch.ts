import { gql } from 'graphql-request';

/** GitLab's validator keeps the first five `errors`, measured alike on seven instances. */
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

export const groupEpicProbe = gql`
  query ProbeGroupEpic {
    group(fullPath: "") {
      epic(iid: "1") {
        id
      }
    }
  }
`;

export const achievementCountsProbe = gql`
  query ProbeAchievementCounts($username: String!) {
    user(username: $username) {
      achievementCounts(first: 0) {
        nodes {
          count
        }
      }
    }
  }
`;
