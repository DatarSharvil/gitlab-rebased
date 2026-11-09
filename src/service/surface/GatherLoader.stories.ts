import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { IN_AN_HOUR } from '../testing/stories';
import GatherLoader from './GatherLoader.vue';
import GatherSets from './GatherSets.vue';
import { type Gathering, showsARun } from './runShown';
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
      h(StorySurface, { gathering, year: YEAR }, () => [
        showsARun(gathering) ? h(GatherLoader, { gathering }) : null,
        gathering.kind === 'whole'
          ? h(GatherSets, null, {
              beside: () =>
                h(RebasedButton, { variant: 'confirm', href: `/a-viewer/${YEAR}` }, () => `Open my ${YEAR}`),
            })
          : null,
      ]),
} satisfies Meta<GatherArgs>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Queued: Story = { args: { gathering: { kind: 'queued', position: 3, of: 9 } } };

export const RunningPartWay: Story = { args: { gathering: { kind: 'sets', done: 4, of: 9 } } };

export const WaitingOnGitLab: Story = { args: { gathering: { kind: 'sets', done: 4, of: 9, until: IN_AN_HOUR } } };

export const Stored: Story = { args: { gathering: { kind: 'whole', of: 9 } } };

export const Stopped: Story = { args: { gathering: { kind: 'stopped' } } };
