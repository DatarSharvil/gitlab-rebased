<script setup lang="ts">
import { defineConfigs, type Edge, type EventHandlers, type Instance, type Node, VNetworkGraph } from "v-network-graph";
import { computed, markRaw, onMounted, reactive, ref, shallowRef } from "vue";
import "v-network-graph/lib/style.css";
import { type ForceEdgeDatum, ForceLayout, type ForceNodeDatum } from "v-network-graph/lib/force-layout";
import { icons } from "./data";
import * as Graph from "./graph";

const iconMap = {
    epic: icons.epic,
    issue: icons.issue,
    mr: icons.mr,
};

interface Props {
    computedGraphData: Graph.GraphData;
    isDark: boolean;
}

const props = defineProps<Props>();

const selectedNodes = shallowRef<string[]>([]);
const selectedEdges = shallowRef<string[]>([]);
const zoomLevel = ref(1);

const tooltipVisible = ref(false);
const tooltipPosition = ref({ x: 0, y: 0 });
const tooltipNode = ref<string | null>(null);
const numOfNodes = computed(() => Object.keys(props.computedGraphData.nodes).length);

const eventHandlers: EventHandlers = {
    "node:click": ({ node }) => {
        selectedNodes.value = [];
        selectedEdges.value = [];

        let rootEpicId: string;

        if (node.startsWith("epic-")) {
            rootEpicId = Graph.getHighestParentEpic(props.computedGraphData, node);
        } else {
            const parentEpicId = Graph.getParentEpic(props.computedGraphData, node);
            if (parentEpicId) {
                rootEpicId = Graph.getHighestParentEpic(props.computedGraphData, parentEpicId);
            } else {
                selectedNodes.value = [node];

                if (node.startsWith("mr-")) {
                    const parentIssues = Graph.getParentIssues(props.computedGraphData, node);
                    selectedNodes.value.push(...parentIssues);

                    const allEdges = Object.entries(props.computedGraphData.edges);
                    const parentIssueEdges = allEdges
                        .filter(([_, edge]) => edge.target === node && parentIssues.includes(edge.source))
                        .map(([edgeId, _]) => edgeId);
                    selectedEdges.value.push(...parentIssueEdges);

                    for (const issue of parentIssues) {
                        const issueDescendants = Graph.getAllDescendantsWithEdges(props.computedGraphData, issue);

                        selectedNodes.value.push(...issueDescendants.nodes);
                        selectedEdges.value.push(...issueDescendants.edges);
                    }
                }

                const { nodes: descendants, edges: descendantEdges } = Graph.getAllDescendantsWithEdges(
                    props.computedGraphData,
                    node,
                );
                selectedNodes.value.push(...descendants);
                selectedEdges.value.push(...descendantEdges);
                return;
            }
        }

        selectedNodes.value.push(rootEpicId);

        const { nodes: descendants, edges: descendantEdges } = Graph.getAllDescendantsWithEdges(
            props.computedGraphData,
            rootEpicId,
        );

        selectedNodes.value.push(...descendants);
        selectedEdges.value.push(...descendantEdges);
    },

    "node:dblclick": ({ node, event }) => {
        event.preventDefault();
        event.stopPropagation();

        tooltipNode.value = node;
        tooltipPosition.value = {
            x: event.clientX,
            y: event.clientY,
        };
        tooltipVisible.value = true;
    },

    "view:click": () => {
        tooltipVisible.value = false;
    },
};

const getNodeRadius = (iconSize: number): number => {
    return Math.round((30 / 28) * iconSize);
};

const initialConfigs = defineConfigs({
    view: {
        autoPanAndZoomOnLoad: "fit-content",
        fit: true,
        minZoomLevel: 0.05,
        maxZoomLevel: 10,
        scalingObjects: true,
        layoutHandler: new ForceLayout({
            positionFixedByDrag: false,
            positionFixedByClickWithAltKey: true,
            noAutoRestartSimulation: true,
            createSimulation: (d3, nodes, edges) => {
                console.profile("forceLink");
                const forceLink = d3
                    .forceLink<ForceNodeDatum, ForceEdgeDatum>(edges)
                    .id((d: { id: string }) => d.id)
                    .distance((node: Node) => {
                        const sourceType = props.computedGraphData.nodes[node.source.id].data.type;
                        const targetType = props.computedGraphData.nodes[node.target.id].data.type;

                        const baseDistance = 80;

                        if (sourceType === "epic" && targetType === "issue") return baseDistance + 50;
                        if (sourceType === "issue" && targetType === "mr") return baseDistance + 50;

                        return baseDistance;
                    })
                    .strength(0.3);
                console.profileEnd("forceLink");

                console.profile("forceSimulation");
                const forceSimulation = d3
                    .forceSimulation(nodes)
                    .force("edge", forceLink)
                    .force(
                        "charge",
                        d3
                            .forceManyBody()
                            .strength((node: Node) => {
                                const nodeEdges = edges.filter(
                                    (e) =>
                                        (e.source as unknown as { id: string }).id === node.id ||
                                        (e.target as unknown as { id: string }).id === node.id,
                                );
                                const isDisconnected = nodeEdges.length === 0;
                                const nodeData = props.computedGraphData.nodes[node.id];
                                return nodeData?.data?.type === "epic"
                                    ? isDisconnected
                                        ? -1000
                                        : -700
                                    : isDisconnected
                                      ? -500
                                      : -300;
                            })
                            .distanceMax(1000),
                    )
                    .force(
                        "collide",
                        d3
                            .forceCollide()
                            .radius((node: Node) => {
                                return node?.data?.type === "epic" ? 300 : 100;
                            })
                            .strength(1),
                    )
                    .force("center", d3.forceCenter().strength(0.03))
                    .stop()
                    .tick(300);
                console.profileEnd("forceSimulation");
                return forceSimulation;
            },
        }),
    },
    node: {
        selectable: true,
        normal: {
            type: "circle",
            radius: (node: Node) => getNodeRadius(node.data.iconSize),
            color: (node: Node) => {
                const type = node.data.type;
                const isDirectlyRelatedToUser = node.data.isDirectlyRelatedToUser;
                if (!isDirectlyRelatedToUser) {
                    return props.isDark ? "#4B5563" : "#9CA3AF";
                }
                switch (type) {
                    case "epic":
                        return props.isDark ? "#9333EA" : "#A855F7";
                    case "issue":
                        return props.isDark ? "#2563EB" : "#3B82F6";
                    case "mr":
                        return props.isDark ? "#16A34A" : "#22C55E";
                    default:
                        return props.isDark ? "#4466cc" : "#6690ff";
                }
            },
            strokeWidth: 2,
            strokeColor: "#000000",
        },
        hover: {
            radius: (node: Node) => getNodeRadius(node.data.iconSize) + 2,
            color: (node: Node) => {
                const type = node.data.type;
                switch (type) {
                    case "epic":
                        return props.isDark ? "#A855F7" : "#C084FC";
                    case "issue":
                        return props.isDark ? "#3B82F6" : "#60A5FA";
                    case "mr":
                        return props.isDark ? "#22C55E" : "#4ADE80";
                    default:
                        return props.isDark ? "#6690ff" : "#88b2ff";
                }
            },
        },
    },
    edge: {
        normal: {
            width: numOfNodes.value > 1000 ? 4 : 8,
            color: props.isDark ? "#4B5563" : "#e3e3e3",
        },
        hover: {
            width: numOfNodes.value > 1000 ? 4 : 8,
            animate: true,
            color: (edge: Edge) => {
                return props.isDark
                    ? selectedEdges.value.includes(edge.id)
                        ? "#ff8000"
                        : "#ff8000"
                    : selectedEdges.value.includes(edge.id)
                      ? "#ffffff"
                      : "#b8bdc6";
            },
        },
        gap: 6,
        type: "curve",
    },
});

const configs = reactive(initialConfigs);

const graph = ref<Instance>();

const collapsedNodes = ref<Set<string>>(new Set());

const toggleCollapse = (nodeId: string) => {
    if (collapsedNodes.value.has(nodeId)) {
        collapsedNodes.value.delete(nodeId);
    } else {
        collapsedNodes.value.add(nodeId);
    }
};

const isNodeVisible = (nodeId: string, rootId: string): boolean => {
    const allEdges = Object.values(props.computedGraphData.edges);
    let currentId = nodeId;

    while (currentId !== rootId) {
        const parentEdge = allEdges.find((edge) => edge.target === currentId);
        if (!parentEdge) break;
        if (collapsedNodes.value.has(parentEdge.source)) return false;
        currentId = parentEdge.source;
    }
    return true;
};

const getNodeColor = (nodeId: string): string => {
    const type = props.computedGraphData.nodes[nodeId]?.data?.type;

    switch (type) {
        case "epic":
            return props.isDark ? "#9333EA" : "#A855F7";
        case "issue":
            return props.isDark ? "#2563EB" : "#3B82F6";
        case "mr":
            return props.isDark ? "#16A34A" : "#22C55E";
        default:
            return props.isDark ? "#4466cc" : "#6690ff";
    }
};

const isTreeVisible = ref(true);

const emit = defineEmits<(e: "graph-ready") => void>();

const NetworkGraphComponent = shallowRef<typeof VNetworkGraph | null>(null);

onMounted(async () => {
    await new Promise((resolve) => setTimeout(resolve, 200));

    NetworkGraphComponent.value = markRaw(VNetworkGraph);

    requestAnimationFrame(() => {
        emit("graph-ready");
    });
});
</script>

<template>
    <div class="h-full w-full network-graph">
        <component
            :is="NetworkGraphComponent"
            v-if="NetworkGraphComponent"
            ref="graph"
            v-model:selected-nodes="selectedNodes"
            v-model:selected-edges="selectedEdges"
            v-model:zoom-level="zoomLevel"
            class="h-full w-full"
            :nodes="computedGraphData.nodes"
            :edges="computedGraphData.edges"
            :configs="configs"
            :event-handlers="eventHandlers"
        >
            <!-- Replace the node component -->
            <template #override-node="{ nodeId, scale, config, ...slotProps }">
                <circle :r="config.radius" :fill="config.color" class="draggable selectable" v-bind="slotProps" />
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    :width="computedGraphData.nodes[nodeId].data.iconSize"
                    :height="computedGraphData.nodes[nodeId].data.iconSize"
                    :x="-computedGraphData.nodes[nodeId].data.iconSize / 2"
                    :y="-computedGraphData.nodes[nodeId].data.iconSize / 2"
                    viewBox="0 0 16 16"
                    preserveAspectRatio="xMidYMid meet"
                    class="fill-white"
                >
                    <component :is="iconMap[props.computedGraphData.nodes[nodeId].data.type]" />
                </svg>
                <foreignObject
                    v-if="zoomLevel > 0.6"
                    width="200"
                    height="30"
                    :x="-100"
                    :y="config.radius + 5"
                    style="pointer-events: none"
                >
                    <div
                        xmlns="http://www.w3.org/2000/svg"
                        class="px-2 py-0.5 rounded-full w-fit mx-auto text-center whitespace-nowrap dark:text-white"
                        :class="{
                            'bg-purple-100/70 dark:bg-purple-950/90 text-base':
                                computedGraphData.nodes[nodeId].data.type === 'epic',
                            'bg-blue-100/70 dark:bg-blue-950/90 text-sm':
                                computedGraphData.nodes[nodeId].data.type === 'issue',
                            'bg-green-100/70 dark:bg-green-950/90 text-xs':
                                computedGraphData.nodes[nodeId].data.type === 'mr',
                        }"
                    >
                        {{ props.computedGraphData.nodes[nodeId].data.name }}
                    </div>
                </foreignObject>
            </template>
        </component>

        <!-- Tooltip Menu -->
        <div
            v-if="tooltipVisible && tooltipNode"
            class="fixed z-50 bg-white dark:bg-neutral-950 rounded-lg shadow-lg border border-neutral-200 dark:border-neutral-800"
            :style="{
                left: `${tooltipPosition.x}px`,
                top: `${tooltipPosition.y}px`,
                transform: 'translate(-50%, -100%)',
                marginTop: '-10px',
            }"
        >
            <div class="py-2">
                <div
                    class="px-4 py-2 text-sm font-semibold text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-neutral-800"
                >
                    {{ Graph.getNodeData(props.computedGraphData, tooltipNode).name }}
                </div>

                <ul class="py-1">
                    <li>
                        <a
                            :href="Graph.getNodeData(props.computedGraphData, tooltipNode).url"
                            target="_blank"
                            class="flex items-center px-4 py-2 text-sm text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                            <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                />
                            </svg>
                            Open
                            {{ Graph.getNodeData(props.computedGraphData, tooltipNode).displayName }}
                        </a>
                    </li>

                    <li>
                        <button
                            v-if="Graph.getNodeData(props.computedGraphData, tooltipNode).type !== 'mr'"
                            class="flex w-full items-center px-4 py-2 text-sm text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                            @click="Graph.openAllDescendants(props.computedGraphData, tooltipNode)"
                        >
                            <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                />
                            </svg>
                            Open All Descendants
                        </button>

                        <!-- Add collapsible section header -->
                        <button
                            class="flex w-full items-center px-4 py-2 text-sm text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 border-t border-neutral-200 dark:border-neutral-800"
                            @click="isTreeVisible = !isTreeVisible"
                        >
                            <svg
                                class="w-4 h-4 mr-2 transition-transform duration-200"
                                :class="{ 'rotate-90': isTreeVisible }"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M9 5l7 7-7 7"
                                />
                            </svg>
                            View Tree
                        </button>

                        <!-- Update the tree container -->
                        <div v-show="isTreeVisible" class="max-h-60 overflow-auto">
                            <div
                                v-for="descendant in Graph.getAllDescendants(props.computedGraphData, tooltipNode)"
                                v-show="isNodeVisible(descendant, tooltipNode)"
                                :key="descendant"
                                class="relative"
                            >
                                <div
                                    class="flex items-center hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                    :style="{
                                        paddingLeft: `${
                                            Graph.getNodeDepth(props.computedGraphData, tooltipNode, descendant) * 1.5
                                        }rem`,
                                    }"
                                >
                                    <!-- Tree line (vertical) -->
                                    <div
                                        v-if="Graph.getNodeDepth(props.computedGraphData, tooltipNode, descendant) > 1"
                                        class="absolute border-l-2 border-neutral-300 dark:border-neutral-800"
                                        :style="{
                                            left: `${
                                                (Graph.getNodeDepth(props.computedGraphData, tooltipNode, descendant) -
                                                    1) *
                                                    1.5 +
                                                0.75
                                            }rem`,
                                            top: '0',
                                            height: '50%',
                                            width: '1px',
                                        }"
                                    ></div>
                                    <!-- Tree line (horizontal) -->
                                    <div
                                        v-if="Graph.getNodeDepth(props.computedGraphData, tooltipNode, descendant) > 1"
                                        class="absolute border-t-2 border-neutral-300 dark:border-neutral-800"
                                        :style="{
                                            left: `${
                                                (Graph.getNodeDepth(props.computedGraphData, tooltipNode, descendant) -
                                                    1) *
                                                    1.5 +
                                                0.75
                                            }rem`,
                                            width:
                                                Graph.getDirectChildren(props.computedGraphData, descendant).length > 0
                                                    ? '0.75rem'
                                                    : '1.5rem',
                                            top: '50%',
                                        }"
                                    ></div>

                                    <!-- Collapse toggle -->
                                    <button
                                        v-if="Graph.getDirectChildren(props.computedGraphData, descendant).length > 0"
                                        class="w-6 h-6 flex items-center justify-center mr-1"
                                        :style="{ color: getNodeColor(descendant) }"
                                        @click="toggleCollapse(descendant)"
                                    >
                                        <svg
                                            class="w-5 h-5 transition-transform duration-200"
                                            :class="{ 'rotate-90': !collapsedNodes.has(descendant) }"
                                            fill="none"
                                            stroke="currentColor"
                                            viewBox="0 0 24 24"
                                        >
                                            <path
                                                stroke-linecap="round"
                                                stroke-linejoin="round"
                                                stroke-width="2.5"
                                                d="M9 5l7 7-7 7"
                                            />
                                        </svg>
                                    </button>
                                    <div v-else class="w-6 h-6"></div>

                                    <!-- Replace bullet point with icon -->
                                    <div
                                        class="w-4 h-4 mr-1 flex items-center justify-center"
                                        :style="{ color: getNodeColor(descendant) }"
                                    >
                                        <component
                                            :is="iconMap[Graph.getNodeData(props.computedGraphData, descendant).type]"
                                            class="w-full h-full fill-current"
                                        />
                                    </div>

                                    <!-- Update the link container to add right padding -->
                                    <a
                                        :href="Graph.getNodeData(props.computedGraphData, descendant).url"
                                        target="_blank"
                                        class="flex-1 py-1.5 text-sm text-neutral-700 dark:text-neutral-200 pr-8"
                                    >
                                        <span class="truncate">{{
                                            Graph.getNodeData(props.computedGraphData, descendant).name
                                        }}</span>
                                    </a>
                                </div>
                            </div>
                        </div>
                    </li>
                </ul>
            </div>

            <!-- Tooltip Arrow -->
            <div
                class="absolute w-3 h-3 bg-white dark:bg-neutral-950 border-r border-b border-neutral-200 dark:border-neutral-800 transform rotate-45"
                style="left: 50%; bottom: -7px; margin-left: -6px"
            ></div>
        </div>
    </div>
</template>

<style scoped>
.label-text {
    filter: drop-shadow(0px 1px 1px rgb(0 0 0 / 0.3));
}

.network-graph {
    position: relative;
}

/* Add any additional styles needed */
</style>
