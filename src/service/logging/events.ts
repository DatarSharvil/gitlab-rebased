import type { Impossibility } from '../publish/impossible';
import type { Withheld } from '../serving/serviceAccount';

/** Of the names Cloud Logging reads a JSON line's `severity` as, the ones anything here writes. */
export type Severity = 'INFO' | 'WARNING' | 'ERROR';

export interface Failure {
  readonly error_type: string;
  readonly error_message: string;
}

export type Refusal =
  | 'no credential'
  | 'unreadable'
  | 'another instance'
  | 'failed checks'
  | 'another account'
  | 'another name'
  | 'private work'
  | Impossibility
  | 'instance disagrees'
  | 'instance unanswered'
  | 'no service account'
  | 'cooling down';

export type PrivateRefusal =
  | Extract<Refusal, 'no credential' | 'instance unanswered' | 'unreadable' | 'another account' | Impossibility>
  | 'no public report'
  | 'more than private work';

export interface Events {
  'Service started': {
    readonly sign_in: 'offered' | 'withheld';
    readonly sign_in_why_not?: string;
    readonly gate: 'on' | 'off' | 'refused';
    readonly gate_why_not?: string;
    readonly publish_check: 'on' | 'off';
    readonly browser_gather: 'on' | 'off';
    readonly private_side: 'on' | 'off';
    readonly service_account: 'offered' | 'withheld';
    readonly service_account_why_not?: Withheld;
  };
  'Service account token expiring': { readonly days_left: number };
  'Service stopping': { readonly signal: NodeJS.Signals };
  'Metrics not exposed': Failure & { readonly port: number };
  'Store stopped answering': Failure;
  'Store answering again': { readonly seconds_out: number };
  'Instance stopped answering': { readonly reason: 'timeout' | 'status' | 'network' };
  'Instance answering again': { readonly seconds_out: number };
  'Report accepted': { readonly year: string; readonly requests: number };
  'Report refused': { readonly reason: Refusal };
  'Private part accepted': { readonly year: string };
  'Private part refused': { readonly reason: PrivateRefusal };
  'Private part not joined': { readonly year: string };
  'Request failed': Failure & {
    readonly route: string;
    readonly method: string;
    readonly status: number;
    readonly stack?: string;
  };
  'Gather ended': {
    readonly run_id: string;
    readonly outcome: 'stored' | 'stopped';
    readonly failed_in?: string;
    readonly sets: number;
    readonly requests: number;
    readonly elapsed_s: number;
  };
  'Stored the report': { readonly year: string };
  'The command stopped': Failure;
  'Astro reported': { readonly astro_level: 'warn' | 'error'; readonly astro_said: string };
}

export type EventName = keyof Events;

export const SEVERITIES: { readonly [Name in EventName]: Severity | ((fields: Events[Name]) => Severity) } = {
  'Service started': 'INFO',
  'Service account token expiring': 'WARNING',
  'Service stopping': 'INFO',
  'Metrics not exposed': 'ERROR',
  'Store stopped answering': 'ERROR',
  'Store answering again': 'INFO',
  'Instance stopped answering': 'WARNING',
  'Instance answering again': 'INFO',
  'Report accepted': 'INFO',
  'Report refused': 'INFO',
  'Private part accepted': 'INFO',
  'Private part refused': 'INFO',
  'Private part not joined': 'WARNING',
  'Request failed': 'ERROR',
  'Gather ended': ({ outcome }) => (outcome === 'stored' ? 'INFO' : 'ERROR'),
  'Stored the report': 'INFO',
  'The command stopped': 'ERROR',
  'Astro reported': ({ astro_level }) => (astro_level === 'warn' ? 'WARNING' : 'ERROR'),
};
