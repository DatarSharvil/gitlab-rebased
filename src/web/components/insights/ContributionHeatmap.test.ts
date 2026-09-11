import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';

// The panel under the heatmap is where a reader is told how a contribution was weighed, and the
// only place they could check. It used to say so in prose, one line per event, beside a table of
// weights in `src/web/figures/activity.ts` that nothing held it to: either could be edited alone, and a
// reader has no way of telling which of the two the figures came from. These rules close that by
// leaving the panel no weight of its own to state.
const HEATMAP = 'src/web/components/insights/ContributionHeatmap.vue';

const { template, scriptSetup } = parse(readFileSync(HEATMAP, 'utf8'), { filename: HEATMAP }).descriptor;
const markup = template?.content ?? '';
const script = scriptSetup?.content ?? '';

/** A weight written into the markup, as against one interpolated out of the module's table. */
const stated = (source: string): string[] => [...source.matchAll(/\+(\d+)\b/g)].map(([, weight]) => weight);

describe('the contribution panel', () => {
  // Three absence checks follow, and all three pass on a template this rule cannot find. It reads
  // the rendering that replaced the prose, so a rewrite past these patterns fails here first.
  it('renders the weights the fold applies, so the rules below cannot pass by reading nothing', () => {
    expect(markup).toContain('v-for="entry in describedWeights"');
    expect(markup).toContain('+{{ entry.weight }}');
    expect(script).toContain('CONTRIBUTION_WEIGHTS.filter');
  });

  it('states no weight of its own, so there is no second copy to fall out of step', () => {
    expect(stated(markup)).toEqual([]);
  });

  // An event a run could not have is withheld by the capability its own entry names. A branch in
  // the panel would be a second list of which events are epics, kept by hand.
  it('withholds an event on the capability its entry names, not on a branch of its own', () => {
    expect(markup).not.toMatch(/capabilities\./);
    expect(script).toContain('props.capabilities[entry.capability]');
  });

  // The rule above the last two expects an empty list, so a detector that matches nothing is green
  // forever. These are the spellings the panel used, and what replaced them.
  it.each([
    ['a weight in a span', '<p class="mb-1">• MR created: <span class="font-mono">+2</span></p>', ['2']],
    ['a weight in the sentence', '<p>Merging a merge request is worth +3.</p>', ['3']],
    ['what replaced them', '<p>• {{ entry.label }}: <span class="font-mono">+{{ entry.weight }}</span></p>', []],
  ])('finds %s', (_case, line, expected) => {
    expect(stated(line)).toEqual(expected);
  });
});
