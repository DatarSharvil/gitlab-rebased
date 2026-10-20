import { describe, expect, it } from 'vitest';
import type { GatheredRecords } from './gathered';
import { type Declared, inRunOrder } from './run_order';

type Name = keyof GatheredRecords;

const declaring = (name: Name, ...takes: Name[]): Declared => ({ takes, gathers: { set: name } });

const names = (processors: readonly Declared[]): string[] => processors.map(({ gathers }) => gathers.set);

describe('the order a run puts its processors in', () => {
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
    const ordered = inRunOrder([
      declaring('epics', 'issues'),
      declaring('user_details', 'issues'),
      declaring('issues'),
    ]);

    expect(names(ordered)).toEqual(['issues', 'epics', 'user_details']);
  });

  it('follows a chain further than one step', () => {
    const ordered = inRunOrder([
      declaring('user_details', 'authored_merge_requests'),
      declaring('authored_merge_requests', 'epics'),
      declaring('epics', 'groups'),
      declaring('groups'),
    ]);

    expect(names(ordered)).toEqual(['groups', 'epics', 'authored_merge_requests', 'user_details']);
  });

  it('refuses a run that takes what nothing in it gathers, rather than failing part-way through', () => {
    expect(() => inRunOrder([declaring('epics', 'groups')])).toThrow('epics takes groups, which no processor');
  });

  it('refuses a cycle, rather than leaving one of them out', () => {
    expect(() => inRunOrder([declaring('epics', 'issues'), declaring('issues', 'epics')])).toThrow('which is a cycle');
  });
});
