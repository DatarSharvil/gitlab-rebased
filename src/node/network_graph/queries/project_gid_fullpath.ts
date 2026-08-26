export type ProjectGidFullpathQuery = {
    projectGids: string[];
};

export type ProjectGidFullpathQueryResponse = {
    projects: {
        nodes: {
            id: string;
            visibility: "public" | "private";
            fullPath: string;
            name: string;
            group?: {
                fullPath: string;
                id: string;
                visibility: "public" | "private";
            };
        }[];
    };
};

export const projectGidFullpathQuery = `
query projectGidFullpathQuery($projectGids: [ID!]!) {
  projects(ids: $projectGids) {
    nodes {
      id
      visibility
      fullPath
      name
      group {
        fullPath
        id
        visibility
      }
    }
  }
}
`;
