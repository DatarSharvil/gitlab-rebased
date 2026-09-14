import { gql } from 'graphql-request';
import type { RunCapabilities } from '~/shared/capabilities';
import { CONNECTION_PAGE } from '../../client';
import type { Bounded } from '../../truncation';

/**
 * How many of a project's issues one request asks about. Tied to the page, because the two used to
 * be equal by coincidence: a batch of a hundred iids against a page that holds a hundred is a
 * request with no headroom at all, and one more iid would have come back a record short with
 * nothing said. Neither number can move without the other now, and the `pageInfo` below reports it
 * if the instance's page turns out not to be this one.
 */
export const ISSUE_BATCH = CONNECTION_PAGE;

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
