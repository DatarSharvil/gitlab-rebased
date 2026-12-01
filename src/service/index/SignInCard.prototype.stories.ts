// PROTOTYPE, not for main. Question: should "Sign in with GitLab" carry the GitLab tanuki, as sign-in
// buttons elsewhere do? Each story is a variant; Today is the baseline. Home is the sign-in page's bar,
// Report is the signed-out button top right of a shared report.
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { BLEED_CONTROLS, PAGE_CONTAINER } from '~/web/components/pageContainer';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';
import { AN_APPLICATION, SIGNED_OUT } from '../testing/stories';
import SignInCardPrototype from './SignInCard.prototype.vue';
import TanukiMark from './TanukiMark.prototype.vue';

const meta = {
  title: 'Prototype: Sign in with GitLab',
  component: SignInCardPrototype,
  args: { application: AN_APPLICATION, mark: 'today' },
  argTypes: { mark: { control: 'inline-radio', options: ['today', 'lead', 'caret', 'key', 'branded'] } },
  parameters: { layout: 'fullscreen', replies: SIGNED_OUT },
} satisfies Meta<typeof SignInCardPrototype>;

export default meta;

type Story = StoryObj<typeof meta>;

export const HomeToday: Story = { name: 'Home · Today (no mark)' };

export const HomeA: Story = { name: 'Home · A: colour tanuki replaces the caret', args: { mark: 'lead' } };

export const HomeB: Story = { name: 'Home · B: caret, then a white tanuki', args: { mark: 'caret' } };

export const HomeC: Story = { name: 'Home · C: tanuki in the enter key', args: { mark: 'key' } };

export const HomeD: Story = { name: 'Home · D: white branded button', args: { mark: 'branded' } };

type Report = 'today' | 'mono' | 'colour';

const reportButton = (report: Report) =>
  h(
    RebasedButton,
    { variant: 'confirm' },
    {
      icon: () =>
        report === 'mono'
          ? h(RebasedIcon, { name: 'tanuki' })
          : report === 'colour'
            ? h(TanukiMark, { size: 16 })
            : null,
      default: () => 'Sign in with GitLab',
    },
  );

const overTheRun = (report: Report) => () =>
  h('div', { class: 'gl-relative gl-w-full gl-min-h-80', style: { background: '#0f0e13' } }, [
    h('div', { class: [BLEED_CONTROLS, PAGE_CONTAINER, 'gl-flex gl-justify-end gl-pt-5'] }, [reportButton(report)]),
  ]);

export const ReportToday: Story = { name: 'Report · Today (no mark)', render: () => overTheRun('today') };

export const ReportMono: Story = { name: 'Report · A: one-colour tanuki icon', render: () => overTheRun('mono') };

export const ReportColour: Story = { name: 'Report · B: colour tanuki', render: () => overTheRun('colour') };
