import type { Node } from "v-network-graph";

export type NodeType = "epic" | "issue" | "mr";

export interface GitLabNode extends Node {
    type: NodeType;
    name: string;
    url: string;
}
