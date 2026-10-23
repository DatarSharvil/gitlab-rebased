import { execFile, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { builtFor, type Side, VISUAL_COMPARE } from '../e2e/visual';

const CARDS = 'scripts/visual_cards.ts';
const BASE = resolve(VISUAL_COMPARE, 'base');

const output = (command: string, args: string[]): string => {
  const { status, stdout, stderr } = spawnSync(command, args, { encoding: 'utf8' });
  if (status !== 0) throw new Error(`${command} ${args.join(' ')} failed:\n${stderr}`);
  return stdout.trim();
};

const quietly = async (what: string, command: string, args: string[], cwd: string): Promise<boolean> => {
  try {
    await promisify(execFile)(command, args, { cwd, maxBuffer: 64 * 1024 * 1024 });
  } catch (error) {
    const { message, stdout = '', stderr = '' } = error as Error & { stdout?: string; stderr?: string };
    console.error(`${what} failed:\n${stdout}${stderr || message}`);
    return false;
  }
  console.log(`✓ ${what}`);
  return true;
};

const build = (tree: string, side: Side) =>
  Promise.all([
    quietly(
      `${side}: Storybook`,
      'pnpm',
      ['exec', 'storybook', 'build', '--quiet', '-o', resolve(builtFor(side, 'storybook'))],
      tree,
    ),
    quietly(`${side}: OG cards`, 'pnpm', ['exec', 'tsx', CARDS, resolve(builtFor(side, 'cards'))], tree),
  ]);

const compare = (): number => {
  const { status, error } = spawnSync('pnpm', ['exec', 'playwright', 'test', '-c', 'playwright.visual.config.ts'], {
    stdio: 'inherit',
  });
  if (error) console.error(`The comparison could not start: ${error.message}`);
  return status ?? 1;
};

const named = process.argv[2] ?? output('git', ['merge-base', 'origin/main', 'HEAD']);
const base = output('git', ['rev-parse', '--verify', `${named}^{commit}`]);
console.log(`Comparing this tree against ${base}`);

await rm(VISUAL_COMPARE, { recursive: true, force: true });
await mkdir(BASE, { recursive: true });
const archive = resolve(VISUAL_COMPARE, 'base.tar');
output('git', ['archive', '--output', archive, base]);
output('tar', ['-xf', archive, '-C', BASE]);
if (!existsSync(join(BASE, CARDS))) await copyFile(CARDS, join(BASE, CARDS));

const store = output('pnpm', ['store', 'path']);
const installed = await quietly(
  'before: pnpm install',
  'pnpm',
  ['install', '--frozen-lockfile', '--prefer-offline', '--store-dir', store],
  BASE,
);
if (!installed) process.exit(1);
const built = await Promise.all([build(BASE, 'before'), build('.', 'after')]);
if (built.flat().includes(false)) process.exit(1);

const compared = compare();

console.log(
  compared === 0
    ? 'No difference.'
    : `Differences above: the before, after and diff images are under ${VISUAL_COMPARE}/results/.`,
);
process.exit(compared);
