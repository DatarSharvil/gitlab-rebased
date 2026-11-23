import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ARCHETYPE_KEYS } from '~/web/index/archetype';
import { A_VIEWER, AN_APPLICATION, SIGNED_OUT } from '../testing/stories';
import LeaderboardPage from './LeaderboardPage.vue';
import type { Shown, ShownRow } from './reading';

const NAMES = ['tanuki', 'mr_merge', 'pipeline-pat', 'rebase.rita', 'squash', 'review_rex', 'cherry', 'diff_dana'];

const rowsFrom = (first: number, count: number): ShownRow[] =>
  Array.from({ length: count }, (_, at) => {
    const rank = first + at;

    return {
      rank: rank === 3 ? 2 : rank,
      subjectId: `gid://gitlab/User/${rank}`,
      username: `${NAMES[rank % NAMES.length]}${rank > NAMES.length ? `_${rank}` : ''}`,
      score: Math.max(1, 98_420 - rank * 1_337 - (rank === 3 ? -1_337 : 0)),
      archetype: rank % 5 === 4 ? null : ARCHETYPE_KEYS[rank % ARCHETYPE_KEYS.length],
      yours: false,
    };
  });

const board = (rows: ShownRow[], over: Partial<Extract<Shown, { kind: 'board' }>> = {}): Shown => ({
  kind: 'board',
  rows,
  page: 1,
  pages: 1,
  search: '',
  previous: undefined,
  next: undefined,
  ...over,
});

const meta = {
  component: LeaderboardPage,
  args: { shown: board([]), signedIn: false, application: AN_APPLICATION },
  parameters: { layout: 'fullscreen', replies: SIGNED_OUT },
} satisfies Meta<typeof LeaderboardPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const OnePage: Story = { args: { shown: board(rowsFrom(1, 7)) } };

const SECOND_PAGE = rowsFrom(21, 20).map((row) =>
  row.rank === 27 ? { ...row, username: A_VIEWER.username, yours: true } : row,
);

export const ManyPages: Story = {
  args: {
    signedIn: true,
    shown: board(SECOND_PAGE, {
      page: 2,
      pages: 7,
      previous: '/bug-run/leaderboard',
      next: '/bug-run/leaderboard?page=3',
    }),
  },
};

export const FirstOfManyPages: Story = {
  args: { shown: board(rowsFrom(1, 20), { pages: 7, next: '/bug-run/leaderboard?page=2' }) },
};

export const SearchResults: Story = {
  args: { shown: board([rowsFrom(5, 1)[0], rowsFrom(12, 1)[0]], { search: 'squash' }) },
};

export const NoSearchResults: Story = { args: { shown: board([], { search: 'nobody-here' }) } };

export const Loading: Story = { args: { shown: { kind: 'loading' } } };

export const Failed: Story = { args: { shown: { kind: 'failed' }, signedIn: undefined } };

export const NoSignIn: Story = { args: { shown: board(rowsFrom(1, 7)), signedIn: undefined, application: undefined } };
