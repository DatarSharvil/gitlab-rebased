import { afterEach, describe, expect, it } from 'vitest';
import { type Board, connectBoard, type Round, sendRound, useBoard } from './board';
import { BUILD_TAG, type Log, TUNING } from './world';

const PLAYED = { seed: 7, log: [[0, 2]] satisfies Log, tuning: TUNING };

const aBoard = (signedIn: boolean, kept = false) => {
  const sent: Round[] = [];
  const board: Board = {
    leaderboard: '/bug-run/leaderboard',
    send: signedIn
      ? async (round) => {
          sent.push(round);
          return kept;
        }
      : undefined,
  };

  return { board, sent };
};

describe('a round that ended', () => {
  it('is sent to the board of a signed-in viewer as the world’s seed and packed log, and this build', () => {
    const { board, sent } = aBoard(true);

    sendRound(board, PLAYED);

    expect(sent).toEqual([{ seed: 7, build: BUILD_TAG, log: '0C' }]);
  });

  it('is on the board when the board says it kept it', async () => {
    expect(await sendRound(aBoard(true, true).board, PLAYED)).toBe(true);
  });

  it('is not on the board when the board did not keep it', async () => {
    expect(await sendRound(aBoard(true, false).board, PLAYED)).toBe(false);
  });

  it('goes nowhere without a board, as on a fork', async () => {
    expect(await sendRound(undefined, PLAYED)).toBe(false);
  });

  it('is not sent with nobody signed in', async () => {
    const { board, sent } = aBoard(false);

    expect(await sendRound(board, PLAYED)).toBe(false);
    expect(sent).toEqual([]);
  });

  it('is not sent when played with other tuning than the game’s own', async () => {
    const { board, sent } = aBoard(true, true);

    expect(await sendRound(board, { ...PLAYED, tuning: { ...TUNING } })).toBe(false);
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
