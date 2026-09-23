import { AsyncLocalStorage } from 'node:async_hooks';

const OF_THE_PROCESS = crypto.randomUUID();

const inFlight = new AsyncLocalStorage<string>();

/** LabKit's header, which is what joins a line here to one in GitLab's own logs. */
const REQUEST_ID = 'x-request-id';

const AN_ID = /^[\w.:-]{1,128}$/;

export const correlationIdFrom = (headers: Headers): string => {
  const arrived = headers.get(REQUEST_ID);

  return arrived !== null && AN_ID.test(arrived) ? arrived : crypto.randomUUID();
};

export const inCorrelation = <T>(id: string, work: () => T): T => inFlight.run(id, work);

export const correlationId = (): string => inFlight.getStore() ?? OF_THE_PROCESS;
