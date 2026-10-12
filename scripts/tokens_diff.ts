import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { generate, installedGitLabUi } from '../src/web/styles/glUtilities';

const DIRECTORY = 'tmp/tokens-diff';
const TOKENS = ['tokens.css', 'tokens.dark.css'];
const VERSION = /^\d+\.\d+\.\d+(-[\w.]+)?$/;

const version = process.argv[2] ?? '';

if (!VERSION.test(version)) {
  console.error('Name the @gitlab/ui version to compare with the installed one, as x.y.z: pnpm tokens:diff <version>');
  process.exit(2);
}

const installed = installedGitLabUi();
const installedVersion = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8')).version;
const prefix = resolve(DIRECTORY, 'packages', version);

await rm(prefix, { recursive: true, force: true });
// Its own dependencies at the versions it names; its tailwindcss peer is this checkout's, as for the installed one.
const { status: installing } = spawnSync(
  'npm',
  ['install', `@gitlab/ui@${version}`, '--prefix', prefix, '--no-save', '--ignore-scripts', '--legacy-peer-deps'],
  { stdio: ['ignore', 'ignore', 'inherit'] },
);
if (installing !== 0) process.exit(installing ?? 1);
const fetched = join(prefix, 'node_modules/@gitlab/ui');

const write = async (from: string, into: string) => {
  await rm(into, { recursive: true, force: true });
  await mkdir(into, { recursive: true });
  await writeFile(join(into, 'gl-utilities.css'), await generate(from));
  for (const file of TOKENS) await copyFile(join(from, 'src/tokens/build/css', file), join(into, file));
  return into;
};

const before = await write(installed, join(DIRECTORY, installedVersion));
const after = await write(fetched, join(DIRECTORY, version));

const { status } = spawnSync('git', ['diff', '--no-index', before, after], { stdio: 'inherit' });

// `git diff --no-index` exits 1 when the files differ, which is the answer rather than a failure.
process.exit(status === 1 ? 0 : (status ?? 1));
