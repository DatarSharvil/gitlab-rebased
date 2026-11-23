import type { Replies, Reply } from '../../../.storybook/replying';
import type { YearHeld } from '../serving/yourYears';
import { A_VIEWER, A_WHOLE_RUN_IN_TURNS } from './stories';

const signedOut = () => ({ signedIn: false, polled: 0, years: [] as YearHeld[] });

export const aMockedService = () => {
  let now = signedOut();

  const theRun = (): Reply => {
    const run = A_WHOLE_RUN_IN_TURNS[Math.min(now.polled, A_WHOLE_RUN_IN_TURNS.length - 1)];
    now.polled += 1;
    if (run?.state === 'stored') now.years = [{ year: '2026', at: run.at, gatheredAt: '2026-09-01T14:00:00.000Z' }];
    return { json: run };
  };

  return {
    reset: () => {
      now = signedOut();
    },
    signIn: () => {
      now.signedIn = true;
    },
    replies: {
      'GET /session': () => (now.signedIn ? { json: { viewer: A_VIEWER, expiresIn: 3600 } } : { status: 204 }),
      '/session': () => {
        now.signedIn = false;
        return { status: 204 };
      },
      '/years': () => ({ json: { years: now.years } }),
      'POST /runs': () => {
        now.polled = 0;
        return theRun();
      },
      '/runs': theRun,
    } satisfies Replies,
  };
};
