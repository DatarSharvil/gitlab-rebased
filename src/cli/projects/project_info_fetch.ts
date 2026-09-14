export const projectDetailsFullPathQuery = `
query projectDetails($fullPath: ID!) {
  project(fullPath: $fullPath) {
    id
    name
    description
    visibility
    webUrl
    fullPath
    group {
      id
      fullPath
      name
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
    description: string;
    visibility: string;
    webUrl: string;
    fullPath: string;
    group?: {
      id: string;
      fullPath: string;
      name: string;
      visibility: string;
    };
  };
};

/**
 * How many ids one `projects(ids:)` goes out with. `first:` below is what decides how many nodes
 * come back, so a batch longer than it arrives short — the two are the same number here on purpose
 * rather than by coincidence, and `pageInfo` is what says so if they ever part.
 */
export const PROJECT_BATCH = 10;

/** Bounded by the ids it is given, which is the tightest bound there is: `pageInfo` says so. */
export const projectDetailsGidQuery = `
query projectDetailsGid($gid: [ID!]) {
  projects(ids: $gid, first: ${PROJECT_BATCH}) {
    pageInfo {
      hasNextPage
    }
    nodes {
    id
    name
    description
    visibility
    webUrl
    fullPath
    group {
      id
      fullPath
      name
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
      description: string;
      visibility: string;
      webUrl: string;
      fullPath: string;
      group?: {
        id: string;
        fullPath: string;
        name: string;
        visibility: string;
      };
    }[];
  };
};

/**
 * disabled: Disable the feature.
 * private: Enable and set the feature to Only project members.
 * enabled: Enable and set the feature to Everyone with access.
 */

export type ProjectFeatureAccessLevel = 'private' | 'enabled' | 'disabled';

export interface ProjectDetailsFetch {
  id: number;
  description: string;
  name: string;
  name_with_namespace: string;
  path: string;
  path_with_namespace: string;
  created_at: string;
  default_branch: string;
  tag_list: string[];
  topics: string[];
  ssh_url_to_repo: string;
  http_url_to_repo: string;
  web_url: string;
  readme_url: string;
  forks_count: number;
  avatar_url: string;
  star_count: number;
  last_activity_at: string;
  namespace: {
    id: number;
    name: string;
    path: string;
    kind: string;
    full_path: string;
    parent_id: null | number;
    avatar_url: string;
    web_url: string;
  };
  container_registry_image_prefix: string;
  _links: {
    self: string;
    repo_branches: string;
    labels: string;
    events: string;
    members: string;
    cluster_agents: string;
  };
  packages_enabled: boolean;
  empty_repo: boolean;
  archived: boolean;
  visibility: 'public' | 'private' | 'internal';
  resolve_outdated_diff_discussions: boolean;
  repository_object_format: string;
  issues_enabled: boolean;
  merge_requests_enabled: boolean;
  wiki_enabled: boolean;
  jobs_enabled: boolean;
  snippets_enabled: boolean;
  container_registry_enabled: boolean;
  service_desk_enabled: boolean;
  can_create_merge_request_in: boolean;
  issues_access_level: ProjectFeatureAccessLevel;
  repository_access_level: ProjectFeatureAccessLevel;
  merge_requests_access_level: ProjectFeatureAccessLevel;
  forking_access_level: ProjectFeatureAccessLevel;
  wiki_access_level: ProjectFeatureAccessLevel;
  builds_access_level: ProjectFeatureAccessLevel;
  snippets_access_level: ProjectFeatureAccessLevel;
  pages_access_level: ProjectFeatureAccessLevel;
  analytics_access_level: ProjectFeatureAccessLevel;
  container_registry_access_level: ProjectFeatureAccessLevel;
  security_and_compliance_access_level: ProjectFeatureAccessLevel;
  releases_access_level: ProjectFeatureAccessLevel;
  environments_access_level: ProjectFeatureAccessLevel;
  feature_flags_access_level: ProjectFeatureAccessLevel;
  infrastructure_access_level: ProjectFeatureAccessLevel;
  monitor_access_level: ProjectFeatureAccessLevel;
  model_experiments_access_level: ProjectFeatureAccessLevel;
  model_registry_access_level: ProjectFeatureAccessLevel;
  emails_disabled: boolean;
  emails_enabled: boolean;
  shared_runners_enabled: boolean;
  lfs_enabled: boolean;
  creator_id: number;
  import_status: string;
  description_html: string;
  updated_at: string;
  ci_config_path: string;
  public_jobs: boolean;
  shared_with_groups: Array<{
    group_id: number;
    group_name: string;
    group_full_path: string;
    group_access_level: number;
    expires_at: string | null;
  }>;
  only_allow_merge_if_pipeline_succeeds: boolean;
  allow_merge_on_skipped_pipeline: boolean;
  request_access_enabled: boolean;
  only_allow_merge_if_all_discussions_are_resolved: boolean;
  remove_source_branch_after_merge: boolean;
  printing_merge_request_link_enabled: boolean;
  merge_method: string;
  squash_option: string;
  enforce_auth_checks_on_uploads: boolean;
  suggestion_commit_message: string;
  merge_commit_template: string | null;
  squash_commit_template: string | null;
  issue_branch_template: string | null;
  warn_about_potentially_unwanted_characters: boolean;
  autoclose_referenced_issues: boolean;
  approvals_before_merge: number;
  mirror: boolean;
  external_authorization_classification_label: string;
  marked_for_deletion_at: string | null;
  marked_for_deletion_on: string | null;
  requirements_enabled: boolean;
  requirements_access_level: ProjectFeatureAccessLevel;
  security_and_compliance_enabled: boolean;
  compliance_frameworks: unknown[];
  merge_pipelines_enabled: boolean;
  merge_trains_enabled: boolean;
  merge_trains_skip_train_allowed: boolean;
  only_allow_merge_if_all_status_checks_passed: boolean;
  allow_pipeline_trigger_approve_deployment: boolean;
  prevent_merge_without_jira_issue: boolean;
  permissions: {
    project_access: null | unknown;
    group_access: null | unknown;
  };
}
