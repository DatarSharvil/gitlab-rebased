import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { generate, installedGitLabUi } from '../src/web/styles/glUtilities';

const DIRECTORY = 'tmp/tokens-diff';
const TOKENS = ['tokens.css', 'tokens.dark.css'];

const run = (command: string, args: string[]): string => {
  const { status, stdout, stderr, error } = spawnSync(command, args, { encoding: 'utf8' });
  if (error) throw error;
  if (status !== 0) throw new Error(`${command} ${args.join(' ')} exited ${status}:\n${stderr}`);
  return stdout.trim();
};

const version = process.argv[2];

if (!version) {
  console.error('Name the @gitlab/ui version to compare with the installed one: pnpm tokens:diff <version>');
  process.exit(2);
}

const installed = installedGitLabUi();
const installedVersion = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8')).version;
const fetched = resolve(DIRECTORY, 'packages', version);

await rm(fetched, { recursive: true, force: true });
await mkdir(fetched, { recursive: true });
const tarball = run('npm', ['pack', `@gitlab/ui@${version}`, '--pack-destination', fetched, '--silent']);
run('tar', ['-xzf', join(fetched, tarball), '-C', fetched, '--strip-components=1']);
// The preset requires lodash-es and tailwindcss, which it finds beside the installed version.
await symlink(dirname(dirname(await realpath(installed))), join(fetched, 'node_modules'));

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
