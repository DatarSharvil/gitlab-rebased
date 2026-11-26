import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type PublishedData, reportFrom, setsMissingFrom } from '../published_files';

export interface Sink {
  write(name: string, records: unknown): Promise<void>;
}

export const toDirectory = (outputPath: string): Sink => ({
  write: async (name, records) => {
    const directory = path.resolve(outputPath);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, `${name}.json`), JSON.stringify(records, null, 2));
  },
});

export interface CollectedSink extends Sink {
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
