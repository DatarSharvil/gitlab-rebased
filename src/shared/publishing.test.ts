import { describe, expect, it } from 'vitest';
import { sentReportSchema } from './publishing';

const sent = (over: Record<string, unknown> = {}) => ({
  kind: 'public report',
  instanceUrl: 'https://gitlab.example.com',
  year: '2025',
  report: { user_info: {} },
  ...over,
});

describe('a report sent to the service', () => {
  it.each([['an instance spelled as nothing', { instanceUrl: '' }]])('is not one carrying %s', (_case, over) => {
    expect(sentReportSchema.safeParse(sent(over)).success).toBe(false);
  });
});
