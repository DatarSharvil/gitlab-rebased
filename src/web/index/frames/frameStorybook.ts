import type { Decorator } from '@storybook/vue3-vite';

export const NARROW = { viewport: { value: '320-568', isRotated: false } };

export const WIDE = { viewport: { value: '1440-900', isRotated: false } };

export const PROGRESS_ARG_TYPES = { progress: { control: { type: 'range', min: 0, max: 1, step: 0.01 } } } as const;

export const FRAME_PARAMETERS = { layout: 'fullscreen' } as const;

export const onStoryBackground: Decorator = () => ({
  template: '<div class="gl-bg-brand-charcoal gl-text-neutral-0"><story /></div>',
});

export const FRAME_META = {
  argTypes: PROGRESS_ARG_TYPES,
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
};
