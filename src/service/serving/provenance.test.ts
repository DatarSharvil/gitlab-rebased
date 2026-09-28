import { describe, expect, it } from 'vitest';
import type { PublishedData } from '~/cli/published_data';
import { publishedCorpus } from '~/cli/published_data_double';
import { provenanceOf, storedReport, storedReportWith, tokenOwnerOf } from './provenance';
import type { Provenance } from './store';
import { accountIn } from './viewing';

const AT = new Date('2027-01-02T03:04:05.678Z');

const VOUCHED = {
  instanceUrl: 'https://gitlab.example.com',
  account: accountIn(publishedCorpus.user_info.id) ?? 0,
  year: '2026',
  at: AT,
};

const reading = (privateWork: boolean): PublishedData => ({
  ...publishedCorpus,
  run_capabilities: { ...publishedCorpus.run_capabilities, privateWork },
});

describe('whose token a run held', () => {
  it.each([
    ['the subject’s, where the run could read their private work', true, 'subject'],
    ['somebody else’s, where it could not', false, 'other'],
  ] as const)('is %s', (_case, privateWork, owner) => {
    expect(tokenOwnerOf(reading(privateWork))).toBe(owner);
  });

  it('is answered by the report rather than by whoever is storing it', () => {
    expect(tokenOwnerOf(reading(false))).not.toBe(tokenOwnerOf(reading(true)));
  });
});

describe('what a writer records about a run', () => {
  it('is the instance it can vouch for, not one a report might claim', () => {
    const elsewhere = { ...VOUCHED, instanceUrl: 'https://gitlab.elsewhere.test' };

    expect(provenanceOf(reading(true), elsewhere).instanceUrl).toBe('https://gitlab.elsewhere.test');
  });

  it('is the instant it was given, to the millisecond the store orders by', () => {
    expect(provenanceOf(reading(true), VOUCHED).gatheredAt).toBe('2027-01-02T03:04:05.678Z');
  });

  it('carries nothing else: a row is three facts, and a page reads them all', () => {
    expect(Object.keys(provenanceOf(reading(true), VOUCHED)).sort()).toEqual([
      'gatheredAt',
      'instanceUrl',
      'tokenOwner',
    ]);
  });
});

describe('the row a report is stored as', () => {
  it('is about the account the writer vouches for, by the id that cannot change hands', () => {
    const row = storedReport(reading(true), { ...VOUCHED, account: 42 });

    expect(row.subjectId).toBe('gid://gitlab/User/42');
    expect(row.username).toBe(publishedCorpus.user_info.username);
  });

  it('is of the year the writer names, a report carrying none of its own', () => {
    expect(storedReport(reading(true), { ...VOUCHED, year: '2019' }).year).toBe('2019');
  });

  it('carries the report it was handed, unchanged', () => {
    const report = reading(false);

    expect(storedReport(report, VOUCHED).report).toBe(report);
  });

  it('reads the same however the writer came by it, given one provenance', () => {
    const derived = storedReport(reading(true), VOUCHED);
    const recorded = storedReportWith(reading(true), VOUCHED.year, provenanceOf(reading(true), VOUCHED));

    expect(recorded).toEqual(derived);
  });

  it('takes a recorded provenance whole, for a run that wrote one down beside its files', () => {
    const recorded: Provenance = {
      instanceUrl: 'https://gitlab.example.com',
      gatheredAt: '2020-01-01T00:00:00.000Z',
      tokenOwner: 'other',
    };
    const row = storedReportWith(reading(true), '2020', recorded);

    // The report says the run read private work; the `.env` beside it says otherwise, and it is what was kept.
    expect(row.provenance).toEqual(recorded);
  });
});
