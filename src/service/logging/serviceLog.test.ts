import { describe, expect, it } from 'vitest';
import { serviceLog } from './serviceLog';

const AT = new Date('2026-09-23T12:34:56.789Z');

const capturing = () => {
  const lines: string[] = [];
  const log = serviceLog(
    (line) => void lines.push(line),
    () => AT,
  );

  return { log, lines, read: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>) };
};

describe('the service log', () => {
  it('writes one line of JSON a call, with the severity Cloud Logging reads and the id it joins on', () => {
    const { log, lines, read } = capturing();

    log.info('No sign-in offered');
    log.warning('A store answered slowly');
    log.error('No store at localhost:5432');

    expect(lines).toHaveLength(3);
    expect(read().map(({ severity }) => severity)).toEqual(['INFO', 'WARNING', 'ERROR']);
    expect(read()[0]).toMatchObject({ time: '2026-09-23T12:34:56.789Z', message: 'No sign-in offered' });
    expect(read()[0].correlation_id).toEqual(expect.any(String));
  });

  it('keeps a message that spans lines to one line of output', () => {
    const { log, lines } = capturing();

    log.error('first\nsecond');

    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).message).toBe('first\nsecond');
  });

  it('writes a failure as one line, its type and its whole cause chain beside the message', () => {
    const { log, read } = capturing();
    const cause = new TypeError('Failed to process issues', { cause: new Error('503 Request timed out') });

    log.failed('The probe could not reach the store', cause);

    expect(read()).toEqual([
      expect.objectContaining({
        severity: 'ERROR',
        message: 'The probe could not reach the store',
        error_type: 'TypeError',
        error_message: 'Failed to process issues\n  caused by: 503 Request timed out',
      }),
    ]);
  });

  it('carries the fields it is handed, and lets none of them stand in for its own', () => {
    const { log, read } = capturing();

    log.at('INFO', 'Stored the report', { run_id: 'a-run', severity: 'DEBUG', correlation_id: 'forged' });

    expect(read()[0]).toMatchObject({ run_id: 'a-run', severity: 'INFO' });
    expect(read()[0].correlation_id).not.toBe('forged');
  });

  it("withholds a subject's identifiers and chatter, a server's log being read by its operator", () => {
    const { log, lines } = capturing();

    log.safe('Fetching project info for closed-group/closed-project');

    expect(log.ref('closed-group/closed-project')).toBe('<withheld>');
    expect(lines).toEqual([]);
  });

  it('names the step a prefixed log is in', () => {
    const { log, read } = capturing();

    log.prefixed('[Issues]').info('Starting');

    expect(read()[0].message).toBe('[Issues] Starting');
  });
});
