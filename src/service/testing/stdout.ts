import { vi } from 'vitest';

/** Every line written to stdout until `vi.restoreAllMocks()`, parsed, and none reaching the terminal. */
export const writtenLines = (): Record<string, unknown>[] => {
  const lines: Record<string, unknown>[] = [];

  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    const line = String(chunk).replace(/\n$/, '');

    if (line.includes('\n')) throw new Error(`Written over more than one line: ${line}`);
    lines.push(JSON.parse(line));
    return true;
  });

  return lines;
};
