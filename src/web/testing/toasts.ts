import type { Play } from '../index/game/engine';

export const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));
