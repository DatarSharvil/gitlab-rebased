export type MenuChoice = 'resume' | 'play' | 'levels' | 'card' | 'bugRun' | 'dashboard';

export interface MenuItem {
  choice: MenuChoice;
  label: string;
}

export interface MenuFor {
  visitor: boolean;
  finished: boolean;
  fromLevel?: boolean;
}

const MOVES: Record<string, (at: number, last: number) => number> = {
  ArrowDown: (at, last) => (at >= last ? 0 : at + 1),
  ArrowUp: (at, last) => (at <= 0 ? last : at - 1),
  Home: () => 0,
  End: (_, last) => last,
};

export const cursorAfter = (key: string, at: number, count: number): number | undefined =>
  Object.hasOwn(MOVES, key) ? MOVES[key]?.(at, count - 1) : undefined;

const DASHBOARD: MenuItem = { choice: 'dashboard', label: 'Dashboard' };

const leadOf = (fromLevel: boolean): MenuItem[] =>
  fromLevel
    ? [
        { choice: 'resume', label: 'Continue' },
        { choice: 'play', label: 'Restart' },
      ]
    : [{ choice: 'play', label: 'Start' }];

export const menuOf = ({ visitor, finished, fromLevel = false }: MenuFor): MenuItem[] =>
  visitor || finished
    ? [
        ...leadOf(fromLevel),
        { choice: 'levels', label: 'Level select' },
        { choice: 'card', label: visitor ? 'Show the card' : 'Show your card' },
        { choice: 'bugRun', label: 'Bug run' },
        DASHBOARD,
      ]
    : [...leadOf(fromLevel), DASHBOARD];
