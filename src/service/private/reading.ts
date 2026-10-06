import { reportIn } from '../serving/reports';
import type { Reading } from '../serving/sides';
import type { Provenance } from '../serving/store';
import { accountIn, sameInstance, type Viewing } from '../serving/viewing';
import { type Signing, sessionOf } from '../session/signing';
import type { PrivateWork } from './work';

const NEVER_KEPT = 'private, no-store';

const theirOwnPage = (
  looking: Viewing | undefined,
  subject: { readonly id: string },
  provenance: Provenance,
): looking is Viewing =>
  looking !== undefined &&
  accountIn(subject.id) === looking.viewer.id &&
  sameInstance(provenance.instanceUrl, looking.instanceUrl);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const joined = (report: unknown, part: unknown): unknown => {
  if (Array.isArray(report) && Array.isArray(part)) return [...report, ...part];
  if (!isRecord(report) || !isRecord(part)) return part ?? report;

  return {
    ...report,
    ...Object.fromEntries(Object.entries(part).map(([key, held]) => [key, joined(report[key], held)])),
  };
};

export const privateReading = (reading: Reading, work: PrivateWork, signing: Signing): Reading => ({
  ...reading,
  reportAt: async (asked, request, now) => {
    const served = await reading.reportAt(asked, request, now);
    const session = served === undefined ? undefined : await sessionOf(request, signing);
    const looking = typeof session === 'object' ? session.looking : undefined;

    if (served === undefined || !theirOwnPage(looking, served.report.user_info, served.provenance)) return served;

    const part = await work.find(looking.viewer.id, served.year);

    return {
      ...served,
      report: await reportIn(joined(served.report, part), `a subject’s own report of ${served.year}`),
      caching: NEVER_KEPT,
    };
  },
});
