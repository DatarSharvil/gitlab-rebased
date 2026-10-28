import { Counter, Gauge, Histogram, Registry } from '@prometheus-io/client';
import { UNATTRIBUTED } from '~/cli/census';
import type { GatheredRecords } from '~/cli/run/gathered';
import { FAILURE_REASONS, STOP_REASONS, type StopReason } from '~/shared/gatherEndings';
import type { PagePath } from '~/web/projections/pageData';
import type { Events, Refusal } from '../logging/events';

type Where = 'server' | 'browser';

type Outcome = Events['Gather ended']['outcome'] | 'gathered';

interface Ending {
  readonly where: Where;
  readonly outcome: Outcome;
  readonly reason?: StopReason;
  readonly seconds?: number;
}

/** The series budget is shared by every Runway service, so no label names a subject or a path. */
export interface Meters {
  readonly contentType: string;
  answered(route: string, method: string, status: number, seconds: number, page?: PagePath): void;
  sent(outcome: 'accepted' | Refusal): void;
  started(where: Where): void;
  gathered(ending: Ending): void;
  requested(processor: string): void;
  resent(processor: string): void;
  paced(processor: string, seconds: number): void;
  failedIn(processor: string): void;
  took(processor: string, seconds: number): void;
  queued(waiting: number, running: number): void;
  limited(): void;
  exposition(): Promise<string>;
}

const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);

const methodOf = (method: string): string => (METHODS.has(method) ? method : 'other');

const classOf = (status: number): string => `${Math.floor(status / 100)}xx`;

const pageOf = (page?: PagePath): string => (page === undefined ? '' : page || 'story');

const OUTCOMES: Record<Where, readonly Outcome[]> = {
  server: ['stored', 'stopped', 'dropped'],
  browser: ['gathered', 'stopped'],
};

const STOPPING: Record<Where, readonly StopReason[]> = { server: STOP_REASONS, browser: FAILURE_REASONS };

/** A run takes five to six minutes, and waits at most an hour on any one rate limit. */
const RUN_SECONDS = [60, 120, 180, 240, 300, 360, 480, 600, 900, 1800, 3600, 7200];

const SETS: Record<keyof GatheredRecords, true> = {
  probed_capabilities: true,
  run_capabilities: true,
  user_info: true,
  groups: true,
  epics: true,
  issues: true,
  assigned_merge_requests: true,
  reviewed_merge_requests: true,
  authored_merge_requests: true,
  contributions: true,
  user_details: true,
};

const PROCESSORS = [...Object.keys(SETS), UNATTRIBUTED];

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
  const starts = new Counter({
    name: 'rebased_gathers_started_total',
    help: 'Gathers started, by where they ran',
    labelNames: ['where'],
    registers,
  });
  const gathers = new Counter({
    name: 'rebased_gathers_total',
    help: 'Gathers ended, by where they ran, outcome, and why one stopped',
    labelNames: ['where', 'outcome', 'reason'],
    registers,
  });
  const lasted = new Histogram({
    name: 'rebased_gather_duration_seconds',
    help: 'Seconds a gather that finished took, by where it ran',
    labelNames: ['where'],
    buckets: RUN_SECONDS,
    registers,
  });
  const gatherRequests = new Counter({
    name: 'rebased_gather_requests_total',
    help: 'Requests a server gather sent the instance, by processor, each counted as it is sent',
    labelNames: ['processor'],
    registers,
  });
  const retries = new Counter({
    name: 'rebased_gather_retries_total',
    help: 'Requests a server gather sent again after the instance failed them, by processor',
    labelNames: ['processor'],
    registers,
  });
  const pacing = new Counter({
    name: 'rebased_gather_paced_seconds_total',
    help: 'Seconds the service account held a server gather back under its per-minute ceiling, by processor',
    labelNames: ['processor'],
    registers,
  });
  const failures = new Counter({
    name: 'rebased_gather_processor_failures_total',
    help: 'Processors that failed in a server gather',
    labelNames: ['processor'],
    registers,
  });
  const processorSeconds = new Counter({
    name: 'rebased_gather_processor_seconds_total',
    help: 'Seconds a server gather spent in each processor',
    labelNames: ['processor'],
    registers,
  });
  const limits = new Counter({
    name: 'rebased_gather_rate_limited_total',
    help: 'Requests the instance answered 429, each pausing every server run',
    registers,
  });
  const runs = new Gauge({
    name: 'rebased_server_runs',
    help: 'Server runs waiting in the queue, and running',
    labelNames: ['state'],
    registers,
  });

  for (const where of ['server', 'browser'] as const) {
    starts.inc({ where }, 0);
    lasted.zero({ where });
    for (const outcome of OUTCOMES[where]) {
      if (outcome !== 'stopped') gathers.inc({ where, outcome }, 0);
      else for (const reason of STOPPING[where]) gathers.inc({ where, outcome, reason }, 0);
    }
  }
  for (const processor of PROCESSORS) {
    for (const counter of [gatherRequests, retries, pacing, failures, processorSeconds]) counter.inc({ processor }, 0);
  }
  runs.set({ state: 'queued' }, 0);
  runs.set({ state: 'running' }, 0);

  return {
    contentType: registry.contentType,
    answered: (route, method, status, seconds, page) => {
      const labels = { route, method: methodOf(method), page: pageOf(page) };

      requests.inc({ ...labels, status: classOf(status) });
      durations.observe(labels, seconds);
    },
    sent: (outcome) => reports.inc({ outcome }),
    started: (where) => starts.inc({ where }),
    gathered: ({ where, outcome, reason, seconds }) => {
      gathers.inc({ where, outcome, ...(reason && { reason }) });
      if (seconds !== undefined) lasted.observe({ where }, seconds);
    },
    requested: (processor) => gatherRequests.inc({ processor }),
    resent: (processor) => retries.inc({ processor }),
    paced: (processor, seconds) => pacing.inc({ processor }, seconds),
    failedIn: (processor) => failures.inc({ processor }),
    took: (processor, seconds) => processorSeconds.inc({ processor }, seconds),
    queued: (waiting, running) => {
      runs.set({ state: 'queued' }, waiting);
      runs.set({ state: 'running' }, running);
    },
    limited: () => limits.inc(),
    exposition: () => registry.metrics(),
  };
};

export const theMeters = meters();
