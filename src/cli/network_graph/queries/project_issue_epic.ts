import { gql } from 'graphql-request';
import type { RunCapabilities } from '~/shared/capabilities';
import { ISSUE_BATCH } from '../../run/batching';
import type { Bounded } from '../../run/truncation';

export type ProjectIssueEpicQuery = {
  projectFullPath: string;
  iids: string[];
};

export type IssueAndEpic = {
  confidential: boolean;
  id: string;
  iid: string;
  title: string;
  webUrl: string;
  epic?: {
    id: string;
    iid: string;
    title: string;
    webUrl: string;
    group?: {
      fullPath: string;
      visibility: 'public' | 'private';
      id: string;
    };
  };
};

export type ProjectIssueEpicProject = {
  id: string;
  fullPath: string;
  visibility: 'public' | 'private';
  name: string;
  group?: {
    id: string;
    visibility: 'public' | 'private';
    fullPath: string;
  };
  issues?: Bounded<IssueAndEpic>;
};

export interface ProjectIssueEpicResponse {
  project: ProjectIssueEpicProject | null;
}

export const projectIssueEpicQuery = (capabilities: RunCapabilities): string => gql`
  query projectIssueEpic($projectFullPath: ID!, $iids: [String!]) {
    project(fullPath: $projectFullPath) {
      id
      fullPath
      visibility
      name
      group {
        fullPath
        id
        visibility
      }
      issues(iids: $iids, first: ${ISSUE_BATCH}) {
        pageInfo {
          hasNextPage
        }
        nodes {
          confidential
          id
          iid
          title
          webUrl
          ${
            capabilities.epics
              ? `epic {
            id
            iid
            title
            webUrl
            group {
              fullPath
              visibility
              id
            }
          }`
              : ''
          }
        }
      }
    }
  }
`;
