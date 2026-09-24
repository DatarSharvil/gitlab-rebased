import { Counter, Histogram, Registry } from '@prometheus-io/client';
import { isSitePath, type SitePath } from '~/web/components/sitePages';
import type { Events, Refusal } from '../logging/events';

export type Sent = 'accepted' | Refusal;

export type GatherOutcome = Events['Gather ended']['outcome'];

/** The series budget is shared by every Runway service, so no label names a subject or a path. */
export interface Meters {
  readonly contentType: string;
  answered(route: string, method: string, status: number, seconds: number, page?: SitePath): void;
  sent(outcome: Sent): void;
  gathered(outcome: GatherOutcome): void;
  requested(processor: string, requests: number): void;
  resent(processor: string): void;
  failedIn(processor: string): void;
  exposition(): Promise<string>;
}

const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);

const methodOf = (method: string): string => (METHODS.has(method) ? method : 'other');

const classOf = (status: number): string => `${Math.floor(status / 100)}xx`;

const pageOf = (page: string | undefined): string => {
  if (page === undefined || !isSitePath(page)) return '';
  return page === '' ? 'story' : page;
};

export const meters = (registry: Registry = new Registry()): Meters => {
  const registers = [registry];
  const requests = new Counter({
    name: 'rebased_http_requests_total',
    help: 'Requests answered, by route template, method, status class and report page',
    labelNames: ['route', 'method', 'status', 'page'],
    registers,
  });
  const durations = new Histogram({
    name: 'rebased_http_request_duration_seconds',
    help: 'Seconds from a request arriving to its response, by route template, method and report page',
    labelNames: ['route', 'method', 'page'],
    registers,
  });
  const reports = new Counter({
    name: 'rebased_reports_sent_total',
    help: 'Reports sent from a browser gather, by whether they were accepted or why they were refused',
    labelNames: ['outcome'],
    registers,
  });
  const gathers = new Counter({
    name: 'rebased_gathers_total',
    help: 'Server gathers ended, by outcome',
    labelNames: ['outcome'],
    registers,
  });
  const gatherRequests = new Counter({
    name: 'rebased_gather_requests_total',
    help: 'Requests a server gather sent the instance, by processor, each attempt counted',
    labelNames: ['processor'],
    registers,
  });
  const retries = new Counter({
    name: 'rebased_gather_retries_total',
    help: 'Requests a server gather sent again after the instance failed them, by processor',
    labelNames: ['processor'],
    registers,
  });
  const failures = new Counter({
    name: 'rebased_gather_processor_failures_total',
    help: 'Processors that failed in a server gather',
    labelNames: ['processor'],
    registers,
  });

  return {
    contentType: registry.contentType,
    answered: (route, method, status, seconds, page) => {
      requests.inc({ route, method: methodOf(method), status: classOf(status), page: pageOf(page) });
      durations.observe({ route, method: methodOf(method), page: pageOf(page) }, seconds);
    },
    sent: (outcome) => reports.inc({ outcome }),
    gathered: (outcome) => gathers.inc({ outcome }),
    requested: (processor, count) => gatherRequests.inc({ processor }, count),
    resent: (processor) => retries.inc({ processor }),
    failedIn: (processor) => failures.inc({ processor }),
    exposition: () => registry.metrics(),
  };
};

export const theMeters = meters();
