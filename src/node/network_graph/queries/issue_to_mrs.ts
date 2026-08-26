import { gql } from "graphql-request";

interface IssueToMRsResponse {
    project: {
        issue: {
            id: string;
            title: string;
            webUrl: string;
            confidential: boolean;
            relatedMergeRequests: {
                nodes: Array<{
                    id: string;
                    title: string;
                    webUrl: string;
                    author: {
                        username: string;
                    };
                    reviewers: {
                        nodes: Array<{
                            username: string;
                        }>;
                    };
                    project: {
                        id: string;
                        name: string;
                        fullPath: string;
                        visibility: "public" | "private";
                        group?: {
                            id: string;
                            fullPath: string;
                            visibility: "public" | "private";
                        };
                    };
                }>;
            };
        };
    };
}

interface IssueToMRsQuery {
    fullPath: string;
    iid: string;
}

export const query = gql`
    query IssueToMRs($fullPath: ID!, $iid: String!) {
        project(fullPath: $fullPath) {
            issue(iid: $iid) {
                id
                title
                webUrl
                confidential
                relatedMergeRequests {
                    nodes {
                        id
                        title
                        webUrl
                        author {
                            username
                        }
                        reviewers {
                            nodes {
                                username
                            }
                        }
                        project {
                            id
                            fullPath
                            visibility
                            name
                            group {
                                id
                                fullPath
                                visibility
                            }
                        }
                    }
                }
            }
        }
    }
`;

export type { IssueToMRsQuery, IssueToMRsResponse };
