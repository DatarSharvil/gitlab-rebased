import { CONNECTION_PAGE } from '../client';

export const projectDetailsFullPathQuery = `
query projectDetails($fullPath: ID!) {
  project(fullPath: $fullPath) {
    id
    name
    visibility
    fullPath
    group {
      id
      fullPath
      visibility
    }
  }
}
`;
export type projectDetailsFullPathQueryVariables = {
  fullPath: string;
};

export type ProjectDetailsFullPathResponse = {
  project?: {
    id: string;
    name: string;
    visibility: string;
    fullPath: string;
    group?: {
      id: string;
      fullPath: string;
      visibility: string;
    };
  };
};

// A full page scores 27 of gitlab.com's complexity limit of 250. Measured 2026-10-20.
export const PROJECT_BATCH = CONNECTION_PAGE;

export const projectDetailsGidQuery = `
query projectDetailsGid($gid: [ID!]) {
  projects(ids: $gid, first: ${PROJECT_BATCH}) {
    pageInfo {
      hasNextPage
    }
    nodes {
    id
    name
    visibility
    fullPath
    group {
      id
      fullPath
      visibility
      }
    }
  }
}
`;

export type projectDetailsGidQueryVariables = {
  gid: string[];
};

export type ProjectDetailsGidResponse = {
  projects?: {
    pageInfo?: { hasNextPage: boolean };
    nodes?: {
      id: string;
      name: string;
      visibility: string;
      fullPath: string;
      group?: {
        id: string;
        fullPath: string;
        visibility: string;
      };
    }[];
  };
};

/** `enabled` is everyone with access; `private` is project members only, which the publish check refuses. */
export type ProjectFeatureAccessLevel = 'private' | 'enabled' | 'disabled';

export interface ProjectDetailsFetch {
  issues_access_level: ProjectFeatureAccessLevel;
  repository_access_level: ProjectFeatureAccessLevel;
  merge_requests_access_level: ProjectFeatureAccessLevel;
}
