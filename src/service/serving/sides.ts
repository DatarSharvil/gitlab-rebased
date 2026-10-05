import { type Asked, reportFor, type Served } from './reports';
import { type ReportStore, theStore } from './store';

export type Mode = 'off';

export interface Reading {
  readonly reportAt: (asked: Asked, request: Request, now: Date) => Promise<Served | undefined>;
  readonly yearsOf: (subject: string) => Promise<string[]>;
}

export interface Sending {
  readonly offersAGather: boolean;
  readonly accept: (request: Request) => Promise<Response>;
}

export interface Sides {
  readonly reading: Reading;
  readonly sending: Sending;
}

const NOTHING_SENT: Sending = { offersAGather: false, accept: async () => new Response(null, { status: 404 }) };

export const composed = (_mode: Mode, store: ReportStore): Sides => ({
  reading: {
    reportAt: (asked, _request, now) => reportFor(asked, store, now),
    yearsOf: (subject) => store.yearsFor(subject),
  },
  sending: NOTHING_SENT,
});

export const theSides = (): Sides => composed('off', theStore());
