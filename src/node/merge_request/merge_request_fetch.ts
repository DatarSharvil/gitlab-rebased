import { gql } from "graphql-request";

export const mergeRequestDetailsFragment = gql`
    fragment MergeRequestDetails on MergeRequest {
        reviewers {
            nodes {
                username
            }
        }
        id
        iid
        title
        webUrl
        state
        createdAt
        mergedAt
        diffStats {
            additions
            deletions
            path
        }
        project {
            name
            visibility
            fullPath
            id
            group {
                fullPath
                id
                visibility
            }
        }
        author {
            username
        }
    }
`;

export const mergeRequestNotesQuery = gql`
    query GetMRNotes($fullPath: ID!, $iid: String!, $after: String) {
        project(fullPath: $fullPath) {
            mergeRequest(iid: $iid) {
                notes(filter: ONLY_COMMENTS, first: 100, after: $after) {
                    pageInfo {
                        hasNextPage
                        endCursor
                    }
                    nodes {
                        author {
                            username
                            name
                        }
                    }
                }
            }
        }
    }
`;

export const mergeRequestCommitsQuery = gql`
    query GetMRCommits($fullPath: ID!, $iid: String!, $after: String) {
        project(fullPath: $fullPath) {
            mergeRequest(iid: $iid) {
                commits(first: 100, after: $after) {
                    pageInfo {
                        hasNextPage
                        endCursor
                    }
                    nodes {
                        author {
                            username
                        }
                    }
                }
            }
        }
    }
`;

export const mergeRequestPipelinesQuery = gql`
    query GetMRPipelines($fullPath: ID!, $iid: String!, $after: String) {
        project(fullPath: $fullPath) {
            mergeRequest(iid: $iid) {
                pipelines(first: 100, after: $after) {
                    pageInfo {
                        hasNextPage
                        endCursor
                    }
                    nodes {
                        duration
                        coverage
                        jobs {
                            nodes {
                                duration
                                status
                            }
                        }
                    }
                }
            }
        }
    }
`;

export const additionalMRInfoQuery = gql`
    query GetMRDetails($fullPath: ID!, $iids: [String!]!) {
        project(fullPath: $fullPath) {
            mergeRequests(iids: $iids) {
                nodes {
                    iid
                    labels {
                        nodes {
                            title
                            color
                        }
                    }
                    milestone {
                        title
                    }
                }
            }
        }
    }
`;

export interface DiffStats {
    additions: number;
    deletions: number;
    path: string;
}

export interface MRNote {
    author?: {
        username: string | null;
        name: string | null;
    };
}

export interface MRCommit {
    author?: {
        username: string | null;
    };
}

export interface MRJob {
    duration: number;
    status: string;
}

export interface MRPipeline {
    duration: number;
    coverage: number;
    jobs: {
        nodes: MRJob[];
    };
}

export interface MergeRequest {
    id: string;
    iid: string;
    title: string;
    webUrl: string;
    state: "merged" | "closed";
    createdAt: string;
    mergedAt: string;
    diffStats: DiffStats[];
    project: {
        name: string;
        visibility: "public" | "private";
        fullPath: string;
        id: string;
        group?: {
            fullPath: string;
            id: string;
            visibility: "public" | "private";
        };
    };
    author: {
        username: string;
    };
    reviewers: {
        nodes: {
            username: string;
        }[];
    };
    notes?: {
        nodes: MRNote[];
    };
    commits?: {
        nodes: MRCommit[];
    };
    pipelines?: {
        nodes: MRPipeline[];
    };
}

export interface MergeRequestNotesResponse {
    project: {
        mergeRequest: {
            notes: {
                pageInfo: {
                    hasNextPage: boolean;
                    endCursor: string;
                };
                nodes: MRNote[];
            };
        };
    };
}

export interface MergeRequestCommitsResponse {
    project: {
        mergeRequest: {
            commits: {
                pageInfo: {
                    hasNextPage: boolean;
                    endCursor: string;
                };
                nodes: MRCommit[];
            };
        };
    };
}

export interface MergeRequestPipelinesResponse {
    project: {
        mergeRequest: {
            pipelines: {
                pageInfo: {
                    hasNextPage: boolean;
                    endCursor: string;
                };
                nodes: MRPipeline[];
            };
        };
    };
}

export interface AdditionalMRInfo {
    labels: {
        nodes: {
            title: string;
            color: string;
        }[];
    };
    milestone?: {
        title: string;
    };
}

export interface AdditionalMRInfoResponse {
    project: {
        mergeRequests: {
            nodes: (AdditionalMRInfo & { iid: string })[];
        };
    };
}

export interface GitLabMRs {
    user: Record<
        string,
        {
            nodes: MergeRequest[];
        }
    >;
}
