<script setup lang="ts">
import { defineConfigs, type Edge, type EventHandlers, type Layouts, type Node, VNetworkGraph } from 'v-network-graph';
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import 'v-network-graph/lib/style.css';
import { icons } from './data';
import * as Graph from './graph';
import { layOutInWorker } from './layOutInWorker';

const props = defineProps<Props>();

const emit = defineEmits<{ 'graph-ready': []; 'layout-failed': [] }>();

interface Props {
  computedGraphData: Graph.GraphData;
  isDark: boolean;
}

const selectedNodes = shallowRef<string[]>([]);
const selectedEdges = shallowRef<string[]>([]);
const zoomLevel = ref(1);

const tooltipVisible = ref(false);
const tooltipPosition = ref({ x: 0, y: 0 });
const tooltipNode = ref<string | null>(null);
const numOfNodes = computed(() => Object.keys(props.computedGraphData.nodes).length);

const eventHandlers: EventHandlers = {
  'node:click': ({ node }) => {
    selectedNodes.value = [];
    selectedEdges.value = [];

    let rootEpicId: string;

    if (node.startsWith('epic-')) {
      rootEpicId = Graph.getHighestParentEpic(props.computedGraphData, node);
    } else {
      const parentEpicId = Graph.getParentEpic(props.computedGraphData, node);
      if (parentEpicId) {
        rootEpicId = Graph.getHighestParentEpic(props.computedGraphData, parentEpicId);
      } else {
        selectedNodes.value = [node];

        if (node.startsWith('mr-')) {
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

  'node:dblclick': ({ node, event }) => {
    event.preventDefault();
    event.stopPropagation();

    tooltipNode.value = node;
    tooltipPosition.value = {
      x: event.clientX,
      y: event.clientY,
    };
    tooltipVisible.value = true;
  },

  'view:click': () => {
    tooltipVisible.value = false;
  },
};

const getNodeRadius = (iconSize: number): number => {
  return Math.round((30 / 28) * iconSize);
};

const colorOf = (type: Graph.NodeType['data']['type'] | undefined): string => {
  switch (type) {
    case 'epic':
      return props.isDark ? '#9333EA' : '#A855F7';
    case 'issue':
      return props.isDark ? '#2563EB' : '#3B82F6';
    case 'mr':
      return props.isDark ? '#16A34A' : '#22C55E';
    default:
      return props.isDark ? '#4466cc' : '#6690ff';
  }
};

const initialConfigs = defineConfigs({
  view: {
    autoPanAndZoomOnLoad: 'fit-content',
    fit: true,
    minZoomLevel: 0.05,
    maxZoomLevel: 10,
    scalingObjects: true,
  },
  node: {
    selectable: true,
    normal: {
      type: 'circle',
      radius: (node: Node) => getNodeRadius(node.data.iconSize),
      color: (node: Node) => {
        if (!node.data.isDirectlyRelatedToUser) {
          return props.isDark ? '#4B5563' : '#9CA3AF';
        }
        return colorOf(node.data.type);
      },
      strokeWidth: 2,
      strokeColor: '#000000',
    },
    hover: {
      radius: (node: Node) => getNodeRadius(node.data.iconSize) + 2,
      color: (node: Node) => {
        const type: Graph.NodeType['data']['type'] = node.data.type;
        switch (type) {
          case 'epic':
            return props.isDark ? '#A855F7' : '#C084FC';
          case 'issue':
            return props.isDark ? '#3B82F6' : '#60A5FA';
          case 'mr':
            return props.isDark ? '#22C55E' : '#4ADE80';
        }
      },
    },
  },
  edge: {
    normal: {
      width: () => (numOfNodes.value > 1000 ? 4 : 8),
      color: () => (props.isDark ? '#4B5563' : '#e3e3e3'),
    },
    hover: {
      width: () => (numOfNodes.value > 1000 ? 4 : 8),
      animate: true,
      color: (edge: Edge) => {
        return props.isDark ? '#ff8000' : selectedEdges.value.includes(edge.id) ? '#ffffff' : '#b8bdc6';
      },
    },
    gap: 6,
    type: 'curve',
  },
});

const configs = reactive(initialConfigs);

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

const getNodeColor = (nodeId: string) => colorOf(props.computedGraphData.nodes[nodeId]?.data?.type);

const isTreeVisible = ref(true);

const layouts = shallowRef<Layouts | null>(null);
const unmounting = new AbortController();

onMounted(() => {
  layOutInWorker(props.computedGraphData, unmounting.signal).then(
    (nodes) => {
      layouts.value = { nodes };
      requestAnimationFrame(() => emit('graph-ready'));
    },
    () => emit('layout-failed'),
  );
});

onBeforeUnmount(() => unmounting.abort());
</script>

<template>
  <div class="gl-h-full gl-w-full gl-relative">
    <VNetworkGraph
      v-if="layouts"
      v-model:selected-nodes="selectedNodes"
      v-model:selected-edges="selectedEdges"
      v-model:zoom-level="zoomLevel"
      class="gl-h-full gl-w-full"
      :nodes="computedGraphData.nodes"
      :edges="computedGraphData.edges"
      :layouts="layouts"
      :configs="configs"
      :event-handlers="eventHandlers"
    >
      <template #override-node="{ nodeId, scale: _scale, config, ...slotProps }">
        <circle :r="config.radius" :fill="config.color" class="draggable selectable" v-bind="slotProps" />
        <svg
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
          :width="computedGraphData.nodes[nodeId].data.iconSize"
          :height="computedGraphData.nodes[nodeId].data.iconSize"
          :x="-computedGraphData.nodes[nodeId].data.iconSize / 2"
          :y="-computedGraphData.nodes[nodeId].data.iconSize / 2"
          viewBox="0 0 16 16"
          preserveAspectRatio="xMidYMid meet"
          class="gl-fill-neutral-0"
        >
          <component :is="icons[props.computedGraphData.nodes[nodeId].data.type]" />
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
            xmlns="http://www.w3.org/1999/xhtml"
            class="gl-px-3 gl-py-1 gl-rounded-full gl-w-fit gl-mx-auto gl-text-center gl-whitespace-nowrap gl-text-strong"
            :class="{
              'gl-bg-status-brand gl-text-lg gl-leading-24': computedGraphData.nodes[nodeId].data.type === 'epic',
              'gl-bg-status-info gl-text-base gl-leading-20': computedGraphData.nodes[nodeId].data.type === 'issue',
              'gl-bg-status-success gl-text-sm gl-leading-16': computedGraphData.nodes[nodeId].data.type === 'mr',
            }"
          >
            {{ props.computedGraphData.nodes[nodeId].data.name }}
          </div>
        </foreignObject>
      </template>
    </VNetworkGraph>

    <div
      v-if="tooltipVisible && tooltipNode"
      class="gl-fixed gl-z-4 gl-bg-default gl-rounded-lg gl-shadow-lg gl-border-1 gl-border-default"
      :style="{
        left: `${tooltipPosition.x}px`,
        top: `${tooltipPosition.y}px`,
        transform: 'translate(-50%, -100%)',
        marginTop: '-10px',
      }"
    >
      <div class="gl-py-3">
        <div
          class="gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-font-bold gl-text-strong gl-border-b-1 gl-border-default"
        >
          {{ Graph.getNodeData(props.computedGraphData, tooltipNode).name }}
        </div>

        <ul class="gl-py-2">
          <li>
            <a
              :href="Graph.getNodeData(props.computedGraphData, tooltipNode).url"
              target="_blank"
              rel="noopener noreferrer"
              class="gl-flex gl-items-center gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-text-default hover:bg-(--gl-action-neutral-background-color-hover)"
            >
              <svg
                aria-hidden="true"
                class="gl-w-5 gl-h-5 gl-mr-3"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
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
              type="button"
              class="gl-flex gl-w-full gl-items-center gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-text-default hover:bg-(--gl-action-neutral-background-color-hover) gl-border-t-1 gl-border-default"
              @click="isTreeVisible = !isTreeVisible"
            >
              <svg
                aria-hidden="true"
                class="gl-w-5 gl-h-5 gl-mr-3 gl-transition-transform gl-duration-medium"
                :class="{ 'gl-rotate-90': isTreeVisible }"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
              </svg>
              View Tree
            </button>

            <div v-show="isTreeVisible" class="gl-max-h-30 gl-overflow-auto">
              <div
                v-for="descendant in Graph.getAllDescendantsWithEdges(props.computedGraphData, tooltipNode).nodes"
                v-show="isNodeVisible(descendant, tooltipNode)"
                :key="descendant"
                class="gl-relative"
              >
                <div
                  class="gl-flex gl-items-center hover:bg-(--gl-action-neutral-background-color-hover)"
                  :style="{
                    paddingLeft: `${Graph.getNodeDepth(props.computedGraphData, tooltipNode, descendant) * 1.5}rem`,
                  }"
                >
                  <div
                    v-if="Graph.getNodeDepth(props.computedGraphData, tooltipNode, descendant) > 1"
                    class="gl-absolute gl-border-l-2 gl-border-default"
                    :style="{
                      left: `${
                        (Graph.getNodeDepth(props.computedGraphData, tooltipNode, descendant) - 1) * 1.5 + 0.75
                      }rem`,
                      top: '0',
                      height: '50%',
                      width: '1px',
                    }"
                  ></div>
                  <div
                    v-if="Graph.getNodeDepth(props.computedGraphData, tooltipNode, descendant) > 1"
                    class="gl-absolute gl-border-t-2 gl-border-default"
                    :style="{
                      left: `${
                        (Graph.getNodeDepth(props.computedGraphData, tooltipNode, descendant) - 1) * 1.5 + 0.75
                      }rem`,
                      width:
                        Graph.getDirectChildren(props.computedGraphData, descendant).length > 0 ? '0.75rem' : '1.5rem',
                      top: '50%',
                    }"
                  ></div>

                  <button
                    v-if="Graph.getDirectChildren(props.computedGraphData, descendant).length > 0"
                    type="button"
                    class="gl-w-6 gl-h-6 gl-flex gl-items-center gl-justify-center gl-mr-2"
                    :style="{ color: getNodeColor(descendant) }"
                    @click="toggleCollapse(descendant)"
                  >
                    <svg
                      class="gl-w-5 gl-h-5 gl-transition-transform gl-duration-medium"
                      :class="{ 'gl-rotate-90': !collapsedNodes.has(descendant) }"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <title>Expand or collapse</title>
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                  <div v-else class="gl-w-6 gl-h-6"></div>

                  <div
                    class="gl-w-5 gl-h-5 gl-mr-2 gl-flex gl-items-center gl-justify-center"
                    :style="{ color: getNodeColor(descendant) }"
                  >
                    <component
                      :is="icons[Graph.getNodeData(props.computedGraphData, descendant).type]"
                      class="gl-w-full gl-h-full gl-fill-current"
                    />
                  </div>

                  <a
                    :href="Graph.getNodeData(props.computedGraphData, descendant).url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="gl-flex-1 gl-py-2-5 gl-text-base gl-leading-20 gl-text-default gl-pr-7"
                  >
                    <span class="gl-truncate">{{ Graph.getNodeData(props.computedGraphData, descendant).name }}</span>
                  </a>
                </div>
              </div>
            </div>
          </li>
        </ul>
      </div>

      <div
        class="gl-absolute gl-w-4 gl-h-4 gl-bg-default gl-border-r-1 gl-border-b-1 gl-border-default gl-transform gl-rotate-45"
        style="left: 50%; bottom: -7px; margin-left: -6px"
      ></div>
    </div>
  </div>
</template>
