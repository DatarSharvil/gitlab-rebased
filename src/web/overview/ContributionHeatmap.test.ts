import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';

// The panel is the only place a reader can check how a contribution was weighed, so a weight of its own is a copy.
const HEATMAP = 'src/web/overview/ContributionHeatmap.vue';

const { template, scriptSetup } = parse(readFileSync(HEATMAP, 'utf8'), { filename: HEATMAP }).descriptor;
const markup = template?.content ?? '';
const script = scriptSetup?.content ?? '';

/** A weight written into the markup, as against one interpolated out of the module's table. */
const stated = (source: string): string[] => [...source.matchAll(/\+(\d+)\b/g)].map(([, weight]) => weight);

describe('the contribution panel', () => {
  // The absence checks below all pass on a template this cannot find, so the rendering is pinned here first.
  it('renders the weights the fold applies, so the rules below cannot pass by reading nothing', () => {
    expect(markup).toContain('v-for="entry in describedWeights"');
    expect(markup).toContain('+{{ entry.weight }}');
    expect(script).toContain('CONTRIBUTION_WEIGHTS.filter');
  });

  it('states no weight of its own, so there is no second copy to fall out of step', () => {
    expect(stated(markup)).toEqual([]);
  });

  // A branch in the panel would be a second list of which events are epics, kept by hand.
  it('withholds an event on the capability its entry names, not on a branch of its own', () => {
    expect(markup).not.toMatch(/capabilities\./);
    expect(script).toContain('props.capabilities[entry.capability]');
  });

  // The rule above expects an empty list, so a detector that matched nothing would be green forever.
  it.each([
    ['a weight in a span', '<p class="mb-1">• MR created: <span class="font-mono">+2</span></p>', ['2']],
    ['a weight in the sentence', '<p>Merging a merge request is worth +3.</p>', ['3']],
    ['what replaced them', '<p>• {{ entry.label }}: <span class="font-mono">+{{ entry.weight }}</span></p>', []],
  ])('finds %s', (_case, line, expected) => {
    expect(stated(line)).toEqual(expected);
  });
});
