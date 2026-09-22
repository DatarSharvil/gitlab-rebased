import { describe, expect, it } from 'vitest';
import type { GatheredRecords } from './gathered';
import { type Declared, inRunOrder } from './run_order';

type Name = keyof GatheredRecords;

const declaring = (name: Name, ...takes: Name[]): Declared => ({ takes, gathers: { set: name } });

const names = (processors: readonly Declared[]): string[] => processors.map(({ gathers }) => gathers.set);

/** Every processor the run builds, declared as it declares itself, in the order `etl.ts` lists them. */
const THE_RUN: Declared[] = [
  declaring('run_capabilities'),
  declaring('user_info'),
  declaring('groups'),
  declaring('epics', 'run_capabilities', 'groups'),
  declaring('issues', 'run_capabilities'),
  declaring('assigned_merge_requests', 'run_capabilities'),
  declaring('reviewed_merge_requests', 'run_capabilities'),
  declaring('authored_merge_requests', 'run_capabilities'),
  declaring(
    'network_graph',
    'run_capabilities',
    'issues',
    'epics',
    'assigned_merge_requests',
    'reviewed_merge_requests',
    'authored_merge_requests',
  ),
  declaring('user_details', 'issues', 'epics', 'reviewed_merge_requests', 'authored_merge_requests'),
];

describe('the order a run puts its processors in', () => {
  it('is the order they were given, where every declaration is already satisfied', () => {
    expect(names(inRunOrder(THE_RUN))).toEqual(names(THE_RUN));
  });

  it('puts a processor after the one whose output it takes, however they were given', () => {
    const shuffled = [
      declaring('user_details', 'issues'),
      declaring('epics', 'groups'),
      declaring('issues'),
      declaring('groups'),
    ];

    expect(names(inRunOrder(shuffled))).toEqual(['issues', 'user_details', 'groups', 'epics']);
  });

  it('puts one before two that take it, rather than once before each', () => {
    const ordered = inRunOrder([declaring('network_graph', 'issues'), declaring('user_details', 'issues'), declaring('issues')]); // biome-ignore format: one run a line

    expect(names(ordered)).toEqual(['issues', 'network_graph', 'user_details']);
  });

  it('leaves a processor that takes nothing where it was', () => {
    const ordered = inRunOrder([declaring('epics', 'groups'), declaring('user_info'), declaring('groups')]);

    expect(names(ordered)).toEqual(['groups', 'epics', 'user_info']);
  });

  it('carries every processor through exactly once, a run being no shorter than what it was given', () => {
    const ordered = inRunOrder(THE_RUN);

    expect(ordered).toHaveLength(THE_RUN.length);
    expect(new Set(ordered).size).toBe(THE_RUN.length);
  });

  it('follows a chain further than one step', () => {
    const ordered = inRunOrder([
      declaring('user_details', 'network_graph'),
      declaring('network_graph', 'epics'),
      declaring('epics', 'groups'),
      declaring('groups'),
    ]);

    expect(names(ordered)).toEqual(['groups', 'epics', 'network_graph', 'user_details']);
  });

  it('refuses a run that takes what nothing in it gathers, rather than failing part-way through', () => {
    expect(() => inRunOrder([declaring('epics', 'groups')])).toThrow('epics takes groups, which no processor');
  });

  it('refuses a cycle, rather than leaving one of them out', () => {
    expect(() => inRunOrder([declaring('epics', 'issues'), declaring('issues', 'epics')])).toThrow('which is a cycle');
  });

  it('orders three merge-request variants before the one that takes all three', () => {
    const ordered = inRunOrder(THE_RUN);
    const graph = names(ordered).indexOf('network_graph');

    for (const variant of ['assigned_merge_requests', 'reviewed_merge_requests', 'authored_merge_requests']) {
      expect(names(ordered).indexOf(variant), variant).toBeLessThan(graph);
    }
  });
});
