import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import EnterBar from '~/web/components/EnterBar.vue';
import { A_VIEWER, IN_AN_HOUR } from '../testing/stories';
import type { Gathering } from './runShown';
import StorySurface from './StorySurface.vue';

interface GatherArgs {
  gathering: Gathering;
}

const YEAR = 2026;

const meta = {
  parameters: { layout: 'fullscreen' },
  render:
    ({ gathering }) =>
    () =>
      h(StorySurface, { gathering, year: YEAR, handle: A_VIEWER.username }, () =>
        gathering.kind === 'whole' ? h(EnterBar, { href: `/${A_VIEWER.username}/${YEAR}` }, () => 'Start') : null,
      ),
} satisfies Meta<GatherArgs>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Queued: Story = { args: { gathering: { kind: 'queued', position: 3, of: 9 } } };

export const RunningPartWay: Story = { args: { gathering: { kind: 'sets', done: 4, of: 9 } } };

export const WaitingOnGitLab: Story = { args: { gathering: { kind: 'sets', done: 4, of: 9, until: IN_AN_HOUR } } };

export const Stored: Story = { args: { gathering: { kind: 'whole', of: 9 } } };

export const Stopped: Story = { args: { gathering: { kind: 'stopped' } } };

export const Playing: Story = {
  args: { gathering: { kind: 'sets', done: 4, of: 9 } },
  play: async ({ canvas, userEvent }) => {
    dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await canvas.findByRole('img', { name: 'Bug run' });
    await new Promise(requestAnimationFrame);
    if (canvas.queryByRole('heading', { name: 'Bug run' })) await userEvent.keyboard('{Enter}');
  },
};
