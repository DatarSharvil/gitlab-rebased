import { afterEach, describe, expect, it } from 'vitest';
import { type Board, connectBoard, type Round, sendRound, useBoard } from './board';
import { BUILD_TAG, type Log, TUNING } from './world';

const PLAYED = { seed: 7, log: [[0, 2]] satisfies Log, tuning: TUNING };

const aBoard = (signedIn: boolean) => {
  const sent: Round[] = [];
  const board: Board = {
    leaderboard: '/bug-run/leaderboard',
    send: signedIn ? (round) => sent.push(round) : undefined,
  };

  return { board, sent };
};

describe('a round that ended', () => {
  it('is sent to the board of a signed-in viewer as the world’s seed and packed log, and this build', () => {
    const { board, sent } = aBoard(true);

    sendRound(board, PLAYED);

    expect(sent).toEqual([{ seed: 7, build: BUILD_TAG, log: '0C' }]);
  });

  it('goes nowhere without a board, as on a fork', () => {
    expect(() => sendRound(undefined, PLAYED)).not.toThrow();
  });

  it('is not sent with nobody signed in', () => {
    const { board, sent } = aBoard(false);

    sendRound(board, PLAYED);

    expect(sent).toEqual([]);
  });

  it('is not sent when played with other tuning than the game’s own', () => {
    const { board, sent } = aBoard(true);

    sendRound(board, { ...PLAYED, tuning: { ...TUNING } });

    expect(sent).toEqual([]);
  });
});

describe('the board connection', () => {
  afterEach(() => connectBoard(undefined));

  it('is none until service code connects one, as on a fork where none does', () => {
    expect(useBoard().value).toBeUndefined();
  });

  it('reaches a game that started before it was connected', () => {
    const read = useBoard();
    const { board } = aBoard(true);

    connectBoard(board);

    expect(read.value).toBe(board);
  });
});
