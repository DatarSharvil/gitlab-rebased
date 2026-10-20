import { applicationOffered } from '../authorising/registration';
import { type Accepting, acceptedFrom } from '../publish/accepting';
import { theReports } from './reports';
import { theServiceAccount } from './serviceAccount';
import { theStore } from './store';

export const gathersInTheBrowser = (env: Record<string, string | undefined> = process.env): boolean =>
  env.REBASED_BROWSER_GATHER === 'on';

interface Sending {
  readonly offersAGather: boolean;
  readonly accept: (request: Request) => Promise<Response>;
}

const NOTHING_SENT: Sending = { offersAGather: false, accept: async () => new Response(null, { status: 404 }) };

export const sendingIn = (inTheBrowser: boolean, wiring: Accepting): Sending =>
  inTheBrowser ? { offersAGather: true, accept: (request) => acceptedFrom(request, wiring) } : NOTHING_SENT;

export const theSending = (): Sending =>
  sendingIn(gathersInTheBrowser(), {
    sessions: theStore(),
    reports: theReports(),
    application: applicationOffered(),
    serviceAccount: () =>
      theServiceAccount().then((account) => ('transport' in account ? account.transport : undefined)),
  });
