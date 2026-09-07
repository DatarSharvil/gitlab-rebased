import { gql } from 'graphql-request';
import type { RunCapabilities } from '../../capabilities/capabilities_etl';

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
  issues?: {
    nodes: IssueAndEpic[];
  };
};

export interface ProjectIssueEpicResponse {
  project: ProjectIssueEpicProject | null;
}

/**
 * We limit by project so that we can reduce the amount of data scanned
 */
export const query = (capabilities: RunCapabilities): string => gql`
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
      issues(iids: $iids) {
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
