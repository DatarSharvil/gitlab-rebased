export interface GitLabRelatedIssue {
    confidential: boolean;
    id: number;
    iid: number;
    project_id?: number | null;
    title?: string | null;
    description?: string | null;
    state?: string | null;
    created_at?: string | null;
    updated_at?: string | null;
    closed_at?: string | null;
    labels?: string[] | null;
    milestone?: {
        title?: string | null;
        due_date?: string | null;
        start_date?: string | null;
    } | null;
    author?: {
        username?: string | null;
        name?: string | null;
    } | null;
    assignees?:
        | {
              username?: string | null;
              name?: string | null;
          }[]
        | null;
    web_url?: string | null;
    weight?: number | null;
}

export type GitLabRelatedIssuesAPIResponse = GitLabRelatedIssue[];
