import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type PublishedData, reportFrom, setsMissingFrom } from '../published_data';

export interface Sink {
  /** Called once per record set, and only ever after its schema has passed. */
  write(name: string, records: unknown): Promise<void>;
}

export const toDirectory = (outputPath: string): Sink => ({
  write: async (name, records) => {
    const directory = path.resolve(outputPath);
    // Per write rather than once per run, so a run that publishes nothing leaves no directory behind.
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, `${name}.json`), JSON.stringify(records, null, 2));
  },
});

export interface CollectedSink extends Sink {
  /** Throws on a run that is a record set short: a caller wants the whole report or the failure. */
  report(): PublishedData;
}

export const toMemory = (): CollectedSink => {
  const written = new Map<string, unknown>();

  return {
    write: (name, records) => {
      written.set(name, records);
      return Promise.resolve();
    },
    report: () => {
      const report = reportFrom(written);

      if (report === undefined) throw new Error(`The run wrote no ${setsMissingFrom(written).join(', ')}`);
      return report;
    },
  };
};
