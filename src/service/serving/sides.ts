import { applicationOffered } from '../authorising/registration';
import { privateReading } from '../private/reading';
import { type PrivateWork, thePrivateWork } from '../private/work';
import { type Accepting, acceptedFrom } from '../publish/accepting';
import { type Asked, reportFor, type Served } from './reports';
import { theServiceAccount } from './serviceAccount';
import { theStore } from './store';

export interface Mode {
  readonly browserGather?: boolean;
  readonly privateSide?: boolean;
}

export const modeIn = (env: Record<string, string | undefined> = process.env): Mode => ({
  browserGather: env.REBASED_BROWSER_GATHER === 'on',
  privateSide: env.REBASED_PRIVATE_SIDE === 'on',
});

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

export const composed = (mode: Mode, wiring: Accepting & { readonly privateWork?: PrivateWork }): Sides => {
  const reading: Reading = {
    reportAt: (asked, _request, now) => reportFor(asked, wiring.store, now),
    yearsOf: (subject) => wiring.store.yearsFor(subject),
  };

  return {
    reading: mode.privateSide
      ? privateReading(reading, wiring.privateWork ?? thePrivateWork(), {
          application: undefined,
          ...wiring,
          sessions: wiring.store,
        })
      : reading,
    sending: mode.browserGather
      ? { offersAGather: true, accept: (request) => acceptedFrom(request, wiring) }
      : NOTHING_SENT,
  };
};

export const theSides = (): Sides =>
  composed(modeIn(), {
    store: theStore(),
    application: applicationOffered(),
    serviceAccount: () =>
      theServiceAccount().then((account) => ('transport' in account ? account.transport : undefined)),
  });
