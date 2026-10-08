import { type ForceEdgeDatum, ForceLayout, type ForceNodeDatum } from 'v-network-graph/lib/force-layout';
import { beforeAll, describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { capturedFiles } from '~/cli/reference/run';
import { networkGraphInputSchema } from '~/shared/networkGraphSchema';
import { computeGraphData, type GraphData } from './graph';
import { layOut, type Positions } from './layout';

const calibratedGraph = async (): Promise<GraphData> => {
  const published = (await capturedFiles()).get('network_graph');
  if (published === undefined) throw new Error('The reference run captured no network_graph.json.');

  return computeGraphData(networkGraphInputSchema.parse(JSON.parse(published)));
};

// Math.sin differs between x64 and arm64 in its last bit, and 300 steps carry that into every position.
const onTheMainThread = (graph: GraphData): Positions => {
  const resolved = (end: string) => (end as unknown as ForceNodeDatum).id;
  const nodePositions = ref<Positions>({});
  const typeOf = (id: string) => graph.nodes[id].data.type;

  new ForceLayout({
    noAutoRestartSimulation: true,
    createSimulation: (d3, nodes, edges) =>
      d3
        .forceSimulation(nodes)
        .force(
          'edge',
          d3
            .forceLink<ForceNodeDatum, ForceEdgeDatum>(edges)
            .id(({ id }) => id)
            .distance(({ source, target }) => {
              const [from, to] = [source, target].map((end) => typeOf(resolved(end)));
              return (from === 'epic' && to === 'issue') || (from === 'issue' && to === 'mr') ? 130 : 80;
            })
            .strength(0.3),
        )
        .force(
          'charge',
          d3
            .forceManyBody<ForceNodeDatum>()
            .strength(({ id }) => {
              const isDisconnected = !edges.some(
                ({ source, target }) => resolved(source) === id || resolved(target) === id,
              );
              if (typeOf(id) === 'epic') return isDisconnected ? -1000 : -700;
              return isDisconnected ? -500 : -300;
            })
            .distanceMax(1000),
        )
        .force(
          'collide',
          d3
            .forceCollide()
            .radius((node) => ((node as { data?: { type?: string } }).data?.type === 'epic' ? 300 : 100))
            .strength(1),
        )
        .force('center', d3.forceCenter().strength(0.03))
        .stop()
        .tick(300),
  }).activate({
    nodePositions,
    nodes: ref(graph.nodes),
    edges: ref(graph.edges),
    emitter: { on: () => undefined, off: () => undefined },
  } as unknown as Parameters<ForceLayout['activate']>[0]);

  return nodePositions.value;
};

describe('layOut', () => {
  let graph: GraphData;

  beforeAll(async () => {
    graph = await calibratedGraph();
  });

  it('places every node of the graph, in the order the graph names them, and nothing else', () => {
    expect(Object.keys(layOut(graph))).toEqual(Object.keys(graph.nodes));
  });

  it("places the calibrated world's graph where v-network-graph's force layout placed it on the main thread", () => {
    expect(
      layOut(graph),
      'layOut moved a node. A change that moves nodes on purpose changes onTheMainThread with it.',
    ).toEqual(onTheMainThread(graph));
  });

  it('lays out a structured clone of the graph, as a worker receives it, the same', () => {
    expect(layOut(structuredClone(graph))).toEqual(layOut(graph));
  });
});
