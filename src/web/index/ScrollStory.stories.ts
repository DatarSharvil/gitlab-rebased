import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { defineComponent, h } from 'vue';
import ContentFrame from './frames/ContentFrame.vue';
import { FRAME_PARAMETERS, NARROW, WIDE } from './frames/frameStories';
import ScrollStory from './ScrollStory.vue';
import type { StoryFrame } from './scrollStory';

const percent = (progress: number) => `${Math.round(progress * 100)}%`;

const StubBookend = defineComponent({
  props: { progress: { type: Number, required: true }, flip: Boolean, title: { type: String, required: true } },
  setup: (props) => () =>
    h('div', { class: 'gl-flex gl-h-svh gl-flex-col gl-justify-end gl-p-[6vw]', 'data-stub': props.title }, [
      h('p', { class: 'gl-text-[clamp(48px,12vw,140px)] gl-font-bold gl-leading-1 gl-mb-5' }, props.title),
      h('p', { class: 'gl-text-brand-gray-02 gl-mb-0', 'data-progress': props.progress }, percent(props.progress)),
    ]),
});

const StubContent = defineComponent({
  props: { progress: { type: Number, required: true }, flip: Boolean, title: { type: String, required: true } },
  setup: (props) => () =>
    h(
      ContentFrame,
      { flip: props.flip, 'data-stub': props.title },
      {
        copy: () => [
          h('p', { class: 'gl-text-brand-gray-02 gl-mb-5' }, props.title),
          h(
            'p',
            { class: 'gl-text-[clamp(60px,min(19vw,11vh),100px)] gl-font-bold gl-leading-1 gl-mb-5 gl-tabular-nums' },
            Math.round(Math.min(1, props.progress / 0.3) * 39).toString(),
          ),
          h('p', { class: 'gl-text-600 gl-font-semibold gl-mb-0', 'data-progress': props.progress }, [
            `Progress ${percent(props.progress)}, `,
            props.flip ? 'flipped' : 'not flipped',
          ]),
        ],
        visualisation: () =>
          h('div', { class: 'gl-relative gl-size-full gl-bg-alpha-light-16', 'aria-label': props.title }, [
            h('div', {
              class: 'gl-absolute gl-inset-x-0 gl-bottom-0 gl-bg-brand-orange-02p',
              style: { height: percent(props.progress) },
            }),
          ]),
      },
    ),
});

const frames: StoryFrame[] = [
  { id: 'cover', label: 'Cover', component: StubBookend, props: { title: 'Rebased' }, length: 0.6 },
  ...['Merge requests', 'Lines of code', 'Active days', 'Busiest month'].map((title) => ({
    id: title,
    label: title,
    component: StubContent,
    props: { title },
  })),
  { id: 'closing', label: 'Closing', component: StubBookend, props: { title: 'What a year' } },
];

const meta = {
  component: ScrollStory,
  args: { frames },
  parameters: FRAME_PARAMETERS,
} satisfies Meta<typeof ScrollStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Narrow: Story = { globals: NARROW };

export const Wide: Story = { globals: WIDE };
