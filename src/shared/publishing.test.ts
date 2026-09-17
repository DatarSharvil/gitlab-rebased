import { describe, expect, it } from 'vitest';
import { sentReportSchema } from './publishing';

const sent = (over: Record<string, unknown> = {}) => ({
  instanceUrl: 'https://gitlab.example.com',
  year: '2025',
  report: { user_info: {} },
  ...over,
});

describe('a report sent to the service', () => {
  it('carries the instance it was gathered from, the year it is of, and the report', () => {
    const read = sentReportSchema.safeParse(sent());

    expect(read.success && read.data).toEqual(sent());
  });

  it.each([
    ['no instance', { instanceUrl: undefined }],
    ['an instance spelled as nothing', { instanceUrl: '' }],
    ['no year', { year: undefined }],
    ['a year that is not one', { year: 'last' }],
    ['a year of two digits, which every island would filter its records by', { year: '25' }],
    ['a year as a number, the store keying rows on the spelling', { year: 2025 }],
    // Strict, as the published schemas are: a field the service does not know is one the sender
    // relies on and this deployment drops in silence.
    ['a field this service has never heard of', { gatheredAt: '2026-01-02T03:04:05Z' }],
  ])('is not one carrying %s', (_case, over) => {
    expect(sentReportSchema.safeParse(sent(over)).success).toBe(false);
  });

  // The report is checked against the schemas the site is built from, which is not a job for the
  // envelope around it: this reads it unopened.
  it('is one whatever the report in it turns out to be', () => {
    expect(sentReportSchema.safeParse(sent({ report: 'not a report at all' })).success).toBe(true);
  });
});
