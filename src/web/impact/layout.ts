import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import type { GraphData, NodeType } from './graph';

export type Positions = Record<string, { x: number; y: number }>;

type Kind = NodeType['data']['type'];

interface LaidOutNode extends SimulationNodeDatum {
  id: string;
}

type LinkEnd = SimulationLinkDatum<LaidOutNode>['source'];

const idOf = (end: LinkEnd): string => (typeof end === 'object' ? end.id : String(end));

const STEPS = 300;
const BASE_DISTANCE = 80;

const distanceBetween = (source: Kind, target: Kind): number =>
  (source === 'epic' && target === 'issue') || (source === 'issue' && target === 'mr')
    ? BASE_DISTANCE + 50
    : BASE_DISTANCE;

const chargeOf = (kind: Kind, isDisconnected: boolean): number => {
  if (kind === 'epic') return isDisconnected ? -1000 : -700;
  return isDisconnected ? -500 : -300;
};

export const layOut = ({ nodes, edges }: GraphData): Positions => {
  const typeOf = (id: string) => nodes[id].data.type;
  const laidOut: LaidOutNode[] = Object.keys(nodes).map((id) => ({ id }));
  const links = Object.values(edges)
    .filter(({ source, target }) => source in nodes && target in nodes)
    .map(({ source, target }) => ({ source, target }));
  const connected = new Set(links.flatMap(({ source, target }) => [source, target]));

  forceSimulation(laidOut)
    .force(
      'edge',
      forceLink<LaidOutNode, SimulationLinkDatum<LaidOutNode>>(links)
        .id(({ id }) => id)
        .distance(({ source, target }) => distanceBetween(typeOf(idOf(source)), typeOf(idOf(target))))
        .strength(0.3),
    )
    .force(
      'charge',
      forceManyBody<LaidOutNode>()
        .strength(({ id }) => chargeOf(typeOf(id), !connected.has(id)))
        .distanceMax(1000),
    )
    .force('collide', forceCollide<LaidOutNode>(100).strength(1))
    .force('center', forceCenter<LaidOutNode>().strength(0.03))
    .stop()
    .tick(STEPS);

  return Object.fromEntries(laidOut.map(({ id, x, y }) => [id, { x: x ?? 0, y: y ?? 0 }]));
};
