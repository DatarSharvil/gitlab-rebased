import { gql } from "graphql-request";

export const issueAuthoredQuery = gql`
    query IssuesAsAuthor($username: String!, $after: String, $startDate: Time!, $endDate: Time!) {
        issues(
            authorUsername: $username
            first: 100
            after: $after
            createdAfter: $startDate
            createdBefore: $endDate
            updatedAfter: $startDate
        ) {
            pageInfo {
                hasNextPage
                endCursor
            }
            nodes {
                id
                iid
                title
                description
                webUrl
                createdAt
                updatedAt
                closedAt
                state
                confidential
                weight
                projectId
                milestone {
                    title
                }
                author {
                    username
                }
                assignees {
                    nodes {
                        username
                    }
                }
                epic {
                    id
                    title
                    confidential
                }
                blockedByIssues {
                    nodes {
                        id
                        title
                    }
                }
                labels {
                    nodes {
                        title
                    }
                }
            }
        }
    }
`;

export const issueAssignedQuery = gql`
    query IssuesAsAssignee($username: String!, $after: String, $startDate: Time!, $endDate: Time!) {
        issues(
            assigneeUsernames: [$username]
            first: 100
            after: $after
            createdAfter: $startDate
            createdBefore: $endDate
            updatedAfter: $startDate
        ) {
            pageInfo {
                hasNextPage
                endCursor
            }
            nodes {
                id
                iid
                title
                description
                webUrl
                createdAt
                updatedAt
                closedAt
                state
                confidential
                weight
                projectId
                milestone {
                    title
                }
                author {
                    username
                }
                assignees {
                    nodes {
                        username
                    }
                }
                epic {
                    id
                    title
                    confidential
                }
                blockedByIssues {
                    nodes {
                        id
                        title
                    }
                }
                labels {
                    nodes {
                        title
                    }
                }
            }
        }
    }
`;

export const issueNotesQuery = gql`
    query IssueNotes($id: IssueID!, $after: String) {
        issue(id: $id) {
            notes(filter: ONLY_COMMENTS, first: 100, after: $after) {
                pageInfo {
                    hasNextPage
                    endCursor
                }
                nodes {
                    id
                    author {
                        username
                    }
                    body
                    createdAt
                }
            }
        }
    }
`;

export const projectDetailsQuery = gql`
    query ProjectDetails($ids: [ID!]!) {
        projects(ids: $ids) {
            nodes {
                id
                name
                fullPath
                visibility
                group {
                    id
                    fullPath
                    visibility
                }
            }
        }
    }
`;

export interface BlockedByIssue {
    id: string;
    title: string;
}

export interface IssueLabel {
    title: string;
}

export interface IssueEpic {
    id: string;
    title: string;
    confidential: boolean;
}

export interface IssueNote {
    id: string;
    author: {
        username: string;
    };
    body: string;
    createdAt: string;
}

export interface Project {
    id: string;
    name: string;
    fullPath: string;
    visibility: "public" | "private";
    group?: {
        id: string;
        fullPath: string;
        visibility: "public" | "private";
    };
}

export interface Issue {
    id: string;
    iid: string;
    title: string;
    description: string | null;
    webUrl: string;
    createdAt: string;
    updatedAt: string | null;
    closedAt: string | null;
    state: string;
    confidential: boolean;
    weight: number | null;
    projectId: string;
    milestone?: {
        title: string;
    } | null;
    epic?: IssueEpic;
    blockedByIssues: {
        nodes: BlockedByIssue[];
    };
    labels: {
        nodes: IssueLabel[];
    };
    notes?: {
        nodes: IssueNote[];
    };
    project?: Project;
    author?: {
        username: string;
    };
    assignees?: {
        nodes: {
            username: string;
        }[];
    };
}

export interface GitLabIssues {
    issues: {
        pageInfo: {
            hasNextPage: boolean;
            endCursor: string;
        };
        nodes: Issue[];
    };
}

export interface IssueNotesResponse {
    issue: {
        notes: {
            pageInfo: {
                hasNextPage: boolean;
                endCursor: string;
            };
            nodes: IssueNote[];
        };
    };
}

export interface ProjectResponse {
    projects: {
        nodes: Project[];
    };
}
