import { openStore, type Provenance, type ReportStore, type StoredReport } from '../serving/store';

/** Neither the instance a fixture names nor an hour any run was at: a row carries what it is given. */
export const GATHERED: Provenance = {
  instanceUrl: 'https://gitlab.example.com',
  gatheredAt: '2027-01-02T03:04:05.000Z',
  tokenOwner: 'subject',
};

/** In memory, because a suite asserting over a file on disk asserts over the last suite that ran. */
export const storing = (...reports: StoredReport[]): ReportStore => {
  const store = openStore(':memory:');

  for (const report of reports) store.save(report);
  return store;
};
