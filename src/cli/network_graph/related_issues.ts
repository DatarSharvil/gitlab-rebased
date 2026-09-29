export interface GitLabRelatedIssue {
  id: number;
  iid: number;
  project_id?: number | null;
}

export type GitLabRelatedIssuesAPIResponse = GitLabRelatedIssue[];
