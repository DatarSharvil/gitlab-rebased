import { onMounted, watch } from 'vue';
import { type Board, connectBoard, type Round } from '~/web/sideQuest/bugRun/board';

export const LEADERBOARD_PATH = '/bug-run/leaderboard';

const SCORES_PATH = '/bug-run/scores';

const AS_JSON = { 'content-type': 'application/json' };

const sending =
  (send: typeof fetch) =>
  (round: Round): void => {
    const body = JSON.stringify(round);

    void send(SCORES_PATH, { method: 'POST', headers: AS_JSON, body, keepalive: true }).catch(() => undefined);
  };

export const boardFor = (signedIn: boolean, send: typeof fetch = fetch): Board => ({
  leaderboard: LEADERBOARD_PATH,
  send: signedIn ? sending(send) : undefined,
});

export const useBoardConnection = (signedIn: () => boolean): void => {
  watch(signedIn, (now) => connectBoard(boardFor(now)), { immediate: true });
  onMounted(() => document.addEventListener('astro:before-swap', () => connectBoard(undefined), { once: true }));
};
