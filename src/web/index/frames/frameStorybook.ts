import type { Decorator } from '@storybook/vue3-vite';
import { defineComponent, h, onMounted, onUnmounted, type PropType, shallowRef, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import BlockLayer from '../BlockLayer.vue';
import { type BlockScene, blockShape, type FrameBlocks, NO_BLOCKS, squareIn } from '../blockLayer';
import { shownProgress } from './frameProgress';

export const NARROW = { viewport: { value: '320-568', isRotated: false } };

export const WIDE = { viewport: { value: '1440-900', isRotated: false } };

export const PROGRESS_ARG_TYPES = { progress: { control: { type: 'range', min: 0, max: 1, step: 0.01 } } } as const;

export const FRAME_PARAMETERS = { layout: 'fullscreen' } as const;

export const FRAME_META = {
  argTypes: PROGRESS_ARG_TYPES,
  parameters: FRAME_PARAMETERS,
};

const HeldBlocks = defineComponent({
  props: {
    blocks: { type: Object as PropType<FrameBlocks>, required: true },
    index: { type: Number, required: true },
    progress: { type: Number, required: true },
  },
  setup(props, { slots }) {
    const root = useTemplateRef<HTMLElement>('root');
    const reduced = useReducedMotion();
    const scene = shallowRef<BlockScene>(NO_BLOCKS);
    let resizing: ResizeObserver | undefined;

    const measure = () => {
      const cell = root.value?.querySelector('[data-blocks]');
      if (!root.value || !cell) return;
      scene.value = {
        label: props.blocks.label,
        blocks: blockShape({
          value: props.blocks.value,
          index: props.index,
          progress: shownProgress(props.progress, reduced.value),
          square: squareIn(cell.getBoundingClientRect(), root.value.getBoundingClientRect()),
        }),
      };
    };

    watch(() => [props.blocks, props.index, props.progress, reduced.value], measure, { flush: 'post' });
    onMounted(() => {
      resizing = new ResizeObserver(measure);
      if (root.value) resizing.observe(root.value);
      measure();
    });
    onUnmounted(() => resizing?.disconnect());

    return () => h('div', { ref: 'root', class: 'gl-relative' }, [slots.default?.(), h(BlockLayer, scene.value)]);
  },
});

const placeInStory = (flip: unknown) => (flip ? 2 : 1);

export const contentFrameMeta = <A>(blocks: (args: A) => FrameBlocks) => {
  const holdBlocks: Decorator = (story, { args }) => ({
    setup: () => () =>
      h(
        HeldBlocks,
        { blocks: blocks(args as A), index: placeInStory(args.flip), progress: Number(args.progress ?? 1) },
        () => h(story()),
      ),
  });
  return { ...FRAME_META, decorators: [holdBlocks] };
};
