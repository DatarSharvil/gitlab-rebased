import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';

const HEATMAP = 'src/web/overview/ContributionHeatmap.vue';

const { template, scriptSetup } = parse(readFileSync(HEATMAP, 'utf8'), { filename: HEATMAP }).descriptor;
const markup = template?.content ?? '';
const script = scriptSetup?.content ?? '';

/** A weight written into the markup, as against one interpolated out of the module's table. */
const stated = (source: string): string[] => [...source.matchAll(/\+(\d+)\b/g)].map(([, weight]) => weight);

describe('the contribution panel', () => {
  it('states no weight of its own, so there is no second copy to fall out of step', () => {
    expect(stated(markup)).toEqual([]);
  });

  it('withholds an event on the capability its entry names, not on a branch of its own', () => {
    expect(markup).not.toMatch(/capabilities\./);
    expect(script).toContain('props.capabilities[entry.capability]');
  });
});
