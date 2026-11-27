import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import RebasedTable from './RebasedTable.vue';

const ROWS = [
  ['rebased-demo', '2026', '3 of 8'],
  ['another-subject', '2025', '8 of 8'],
];

const meta = {
  component: RebasedTable,
  args: { columns: [{ text: 'Username' }, { text: 'Year' }, { text: 'Sets' }] },
  render: (args) => ({
    setup: () => () =>
      h(RebasedTable, args, () =>
        ROWS.map((row) =>
          h(
            'tr',
            { class: 'gl-border-t-1 gl-border-default' },
            row.map((text) => h('td', { class: 'gl-px-3 gl-py-2-5' }, text)),
          ),
        ),
      ),
  }),
} satisfies Meta<typeof RebasedTable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
