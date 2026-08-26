import { gql } from "graphql-request";

export interface EpicWorkItemQuery {
    fullGroupPath: string;
    iid: string;
}

export interface EpicWorkItemResponse {
    group: {
        id: string;
        fullPath: string;
        visibility: "public" | "private";

        workItem: {
            id: string;
            title: string;
            confidential: boolean;
            author: {
                id: string;
                name: string;
            };
            webUrl: string;
            state: string;
            widgets?: {
                children?: {
                    nodes: {
                        iid: string;
                        id: string;
                        title: string;
                        workItemType: {
                            name: "Issue" | "Epic";
                        };
                    }[];
                };
                parent?: {
                    title: string;
                    id: string;
                    iid: string;
                };
            }[];
        };
    };
}

export const query = gql`
    query DetailedEpicWorkItem($fullGroupPath: ID!, $iid: String!) {
        group(fullPath: $fullGroupPath) {
            id
            fullPath
            visibility
            workItem(iid: $iid) {
                id
                title
                confidential
                author {
                    id
                    name
                }
                webUrl
                state
                widgets {
                    ... on WorkItemWidgetHierarchy {
                        children {
                            nodes {
                                iid
                                id
                                title
                                workItemType {
                                    name
                                }
                            }
                        }
                        parent {
                            title
                            id
                            iid
                        }
                    }
                }
            }
        }
    }
`;
