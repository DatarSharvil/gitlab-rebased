import type { Meta, StoryContext, StoryObj } from '@storybook/vue3-vite';
import { browser, holdAuthorisation } from '../authorising/browser';
import { aGatherGrant } from '../testing/authorisationDouble';
import { AN_APPLICATION, ASKING, SIGNED_IN, SIGNED_OUT } from '../testing/stories';
import GatherCard from './GatherCard.vue';

const meta = {
  component: GatherCard,
  args: { application: AN_APPLICATION },
  parameters: { layout: 'fullscreen', replies: SIGNED_OUT },
} satisfies Meta<typeof GatherCard>;

export default meta;

type Story = StoryObj<typeof meta>;

const GITLAB = new URL(AN_APPLICATION.instanceUrl).origin;

const gitLabAnswering =
  (answered: number) =>
  (_context: StoryContext): (() => void) => {
    const before = window.fetch;
    let asked = 0;

    holdAuthorisation(browser().tab, aGatherGrant());
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);

      if (url.origin !== GITLAB) return before.call(window, input, init);
      asked += 1;
      return asked <= answered ? Promise.resolve(Response.json([])) : new Promise<Response>(() => {});
    };
    return () => {
      window.fetch = before;
      holdAuthorisation(browser().tab, aGatherGrant(0));
    };
  };

const gathered = async ({ canvas, userEvent }: StoryContext): Promise<void> => {
  await userEvent.click(await canvas.findByRole('button', { name: /^Gather my \d{4}$/ }));
};

export const Default: Story = {};

export const Asking: Story = { parameters: { replies: ASKING } };

export const NoSignIn: Story = { args: { application: undefined } };

export const SignedIn: Story = { parameters: { replies: SIGNED_IN } };

const GATHERING = { replies: { ...SIGNED_IN, 'POST /gathered': { status: 204 } } };

export const Running: Story = { parameters: GATHERING, beforeEach: gitLabAnswering(0), play: gathered };

export const Stopped: Story = {
  parameters: GATHERING,
  beforeEach: gitLabAnswering(Number.POSITIVE_INFINITY),
  play: gathered,
};
