// PROTOTYPE, throwaway: the `treatment` arg every prototype story carries, so today's card and the
// story treatment can be compared in place.
import { h, type VNode } from 'vue';

export type Treatment = 'today' | 'story';

export const TREATMENT = {
  args: { treatment: 'story' as Treatment },
  argTypes: {
    treatment: {
      control: 'inline-radio' as const,
      options: ['today', 'story'] as Treatment[],
      description: 'today: the card as served now. story: on the cover’s ground.',
    },
  },
  parameters: { layout: 'fullscreen' },
};

/** As `src/service/pages/index.astro` lays the card out today. */
export const asToday = (card: VNode, width = 'gl-max-w-62'): VNode =>
  h('div', { class: 'gl-grid gl-min-h-svh gl-place-items-center gl-bg-application-chrome gl-p-6' }, [
    h('main', { class: `gl-w-full ${width}` }, [card]),
  ]);
