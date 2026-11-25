import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h, onMounted, ref } from 'vue';
import PrivateYearPanel from '../dashboard/PrivateYearPanel.prototype.vue';
import EndScreen from './EndScreen.vue';
import { FIXTURE_YEAR } from './figureFixtures';
import { endCard } from './game/end/endCard';
import { canvasMeasure, paintDrawing } from './game/end/paintCard';
import { privateCardDrawing } from './game/end/privateCard.prototype';
import { LEVEL_PLANS } from './game/levelPlans';
import { MOMENTS, type Moment } from './game/playLevel';
import {
  CARD_TAKE_NAMES,
  CARD_TAKES,
  type CardTake,
  cardFacts,
  FORK_TAKE_NAMES,
  FORK_TAKES,
  type ForkTake,
  LEVEL_TAKE_NAMES,
  LEVEL_TAKES,
  type LevelTake,
  PRIVATE_CONTEXT,
  PRIVATE_FACTS,
  PRIVATE_FIGURES,
  PRIVATE_READER,
  privateRun,
} from './privateYear.prototype';
import StoryGame from './StoryGame.vue';
import StoryRun from './StoryRun.vue';

interface Takes {
  level: LevelTake;
  card: CardTake;
  fork: ForkTake;
  moment: Moment;
}

const hidden = { table: { disable: true } } as const;

const meta: Meta<Takes> = {
  title: 'Prototype/Private year',
  parameters: { layout: 'fullscreen' },
  argTypes: {
    level: { control: { type: 'radio', labels: LEVEL_TAKE_NAMES }, options: [...LEVEL_TAKES] },
    card: { control: { type: 'radio', labels: CARD_TAKE_NAMES }, options: [...CARD_TAKES] },
    fork: { control: { type: 'radio', labels: FORK_TAKE_NAMES }, options: [...FORK_TAKES] },
    moment: { control: { type: 'inline-radio' }, options: [...MOMENTS] },
  },
  args: { level: 'day-one', card: 'cells', fork: 'under-card', moment: 'payoff' },
};

export default meta;

type Story = StoryObj<Meta<Takes>>;

const endOf = ({ card, fork }: Takes) => ({ facts: PRIVATE_FACTS, card, fork });

export const Run: Story = {
  name: 'Run, Boot to the card',
  argTypes: { moment: hidden },
  tags: ['live'],
  render: (args) => () =>
    h(StoryRun, {
      key: `${args.level}-${args.card}-${args.fork}`,
      figures: PRIVATE_FIGURES,
      context: PRIVATE_CONTEXT,
      stages: privateRun(args.level),
      privateYear: endOf(args),
    }),
};

const playing = (index: number, { level: take, moment }: Takes) => {
  const story = privateRun(take)[index];
  const plan = story && LEVEL_PLANS.find(({ id }) => id === story.id);
  if (!story || !plan) throw new Error(`a private run has no level ${index + 1}`);
  return () =>
    h(StoryGame, {
      key: `${take}-${moment}`,
      story,
      level: plan.build(story, PRIVATE_CONTEXT),
      moment,
      route: plan.route(),
    });
};

export const Boot: Story = {
  argTypes: { level: hidden, card: hidden, fork: hidden },
  args: { moment: 'arrival' },
  render: (args) => playing(0, args),
};

export const TimeOnGitLab: Story = {
  name: 'Time on GitLab',
  argTypes: { card: hidden, fork: hidden },
  render: (args) => playing(1, args),
};

export const YourClass: Story = {
  name: 'Your class',
  argTypes: { level: hidden, card: hidden, fork: hidden },
  render: (args) => playing(2, args),
};

export const TheEndScreen: Story = {
  name: 'End screen',
  argTypes: { level: hidden, moment: hidden },
  render: (args) => () =>
    h('div', { style: 'position: relative; height: 100vh' }, [
      h(EndScreen, {
        key: `${args.card}-${args.fork}`,
        figures: PRIVATE_FIGURES,
        username: PRIVATE_READER.username,
        year: FIXTURE_YEAR,
        got: 3,
        levels: 3,
        privateYear: endOf(args),
      }),
    ]),
};

const FONTS = ['600 92px "GitLab Sans"', '500 110px "GitLab Sans"', '400 20px "GitLab Sans"', '500 16px "GitLab Mono"'];

const canvasOf = (width: number, height: number) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

const CardCanvas = {
  props: { take: { type: String, required: true } },
  setup(props: { take: CardTake }) {
    const canvas = ref<HTMLCanvasElement>();
    onMounted(async () => {
      await Promise.all(FONTS.map((font) => document.fonts.load(font))).catch(() => undefined);
      const card = endCard(PRIVATE_FIGURES, PRIVATE_READER.username, FIXTURE_YEAR);
      const shown = {
        ...card,
        tag: `Year ${PRIVATE_FACTS.yearWord}`,
        since: `since ${PRIVATE_FACTS.joinedShort}`,
      };
      const measure = canvasMeasure(canvasOf(1, 1).getContext('2d') as CanvasRenderingContext2D);
      if (canvas.value)
        paintDrawing(canvas.value, privateCardDrawing(shown, cardFacts(), props.take, measure, 2), canvasOf);
    });
    return () =>
      h('figure', { style: 'margin: 0; display: grid; gap: 12px' }, [
        h('canvas', { ref: canvas, style: 'width: 100%; height: auto; border-radius: 4% / 2.9%' }),
        h(
          'figcaption',
          { style: 'font: 500 12px/1.4 var(--f-mono, monospace); color: #c9c6d2' },
          CARD_TAKE_NAMES[props.take],
        ),
      ]);
  },
};

export const Cards: Story = {
  name: 'Cards, side by side',
  argTypes: { level: hidden, card: hidden, fork: hidden, moment: hidden },
  render: () => () =>
    h(
      'div',
      {
        style:
          'min-height: 100vh; padding: 32px; background: #050408; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; align-items: start',
      },
      CARD_TAKES.map((take) => h(CardCanvas, { key: take, take })),
    ),
};

export const Dashboard: Story = {
  name: 'Dashboard, the personal panel',
  globals: { theme: 'dark' },
  argTypes: { level: hidden, card: hidden, fork: hidden, moment: hidden },
  render: () => () =>
    h(PrivateYearPanel, {
      facts: PRIVATE_FACTS,
      name: PRIVATE_READER.name,
      username: PRIVATE_READER.username,
      avatarUrl: PRIVATE_READER.avatarUrl,
      year: FIXTURE_YEAR,
    }),
};
