import { applicationOffered } from '../authorising/registration';
import { told } from '../gathered/telling';
import { type Accepting, acceptedFrom } from '../publish/accepting';
import { theReports } from './reports';
import { theServiceAccount } from './serviceAccount';
import { theStore } from './store';

export const gathersInTheBrowser = (env: Record<string, string | undefined> = process.env): boolean =>
  env.REBASED_BROWSER_GATHER === 'on';

interface Sending {
  readonly offersAGather: boolean;
  readonly accept: (request: Request) => Promise<Response>;
  readonly tell: (request: Request) => Promise<Response>;
}

const NOT_HERE = async (): Promise<Response> => new Response(null, { status: 404 });

const NOTHING_SENT: Sending = { offersAGather: false, accept: NOT_HERE, tell: NOT_HERE };

export const sendingIn = (inTheBrowser: boolean, wiring: Accepting): Sending =>
  inTheBrowser
    ? {
        offersAGather: true,
        accept: (request) => acceptedFrom(request, wiring),
        tell: (request) => told(request, wiring),
      }
    : NOTHING_SENT;

export const theSending = (): Sending =>
  sendingIn(gathersInTheBrowser(), {
    sessions: theStore(),
    reports: theReports(),
    application: applicationOffered(),
    serviceAccount: () => theServiceAccount().then((account) => ('transport' in account ? account : undefined)),
  });
