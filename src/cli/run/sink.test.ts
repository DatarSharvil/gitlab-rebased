import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PUBLISHED_FILES } from '../published_data';
import { toDirectory, toMemory } from './sink';

const cleaning: string[] = [];

afterEach(async () => {
  await Promise.all(cleaning.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

const somewhere = async () => {
  const path = await mkdtemp(join(tmpdir(), 'rebased-sink-'));
  cleaning.push(path);
  return path;
};

describe('the sink that writes files', () => {
  it('names the file for the record set, under the directory it was given', async () => {
    const outputPath = await somewhere();

    await toDirectory(outputPath).write('issues', { publicIssues: [] });

    expect(await readdir(outputPath)).toEqual(['issues.json']);
  });

  // The site's own reader parses this, and a reviewer reads a diff of it: both want the indentation.
  it('writes JSON indented by two, which is the shape every committed capture is in', async () => {
    const outputPath = await somewhere();

    await toDirectory(outputPath).write('issues', { publicIssues: [{ id: '1' }] });

    expect(await readFile(join(outputPath, 'issues.json'), 'utf8')).toBe(
      '{\n  "publicIssues": [\n    {\n      "id": "1"\n    }\n  ]\n}',
    );
  });

  it('makes the directory a first run has nothing in yet', async () => {
    const outputPath = join(await somewhere(), 'published');

    await toDirectory(outputPath).write('epics', { publicEpics: [] });

    expect(await readdir(outputPath)).toEqual(['epics.json']);
  });

  // A run the gate is about to fail leaves the directory it would have written to unmade.
  it('leaves no directory behind when nothing was written to it', async () => {
    const outputPath = join(await somewhere(), 'published');

    toDirectory(outputPath);

    await expect(stat(outputPath)).rejects.toThrow();
  });

  it('overwrites the file a previous run left, rather than appending to it', async () => {
    const outputPath = await somewhere();
    const sink = toDirectory(outputPath);

    await sink.write('epics', { publicEpics: [{ id: 'first' }] });
    await sink.write('epics', { publicEpics: [] });

    expect(JSON.parse(await readFile(join(outputPath, 'epics.json'), 'utf8'))).toEqual({ publicEpics: [] });
  });
});

describe('the sink that keeps the report in memory', () => {
  const wholeReport = async () => {
    const sink = toMemory();
    await Promise.all(PUBLISHED_FILES.map((file) => sink.write(file, { written: file })));

    return sink;
  };

  it('hands back every record set the run wrote, under the name the site reads it by', async () => {
    const sink = await wholeReport();

    expect(Object.keys(sink.report()).sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  it('hands back the value itself, so a caller with no filesystem need parse nothing', async () => {
    const sink = toMemory();
    const records = { publicIssues: [] };
    await Promise.all(PUBLISHED_FILES.map((file) => sink.write(file, file === 'issues' ? records : {})));

    expect(sink.report().issues).toBe(records);
  });

  // A short report is a run that failed part-way through, and a caller handed one publishes a thin year.
  it('refuses a report the run is a record set short of, and names what is missing', async () => {
    const sink = toMemory();
    await Promise.all(PUBLISHED_FILES.filter((file) => file !== 'user_details').map((file) => sink.write(file, {})));

    expect(() => sink.report()).toThrow(/user_details/);
  });

  it('keeps nothing the report does not name, so an unpublished record set cannot reach a caller', async () => {
    const sink = await wholeReport();
    await sink.write('groups', { groups: [] });

    expect(sink.report()).not.toHaveProperty('groups');
  });
});
