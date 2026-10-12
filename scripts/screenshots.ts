import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
const image = `mcr.microsoft.com/playwright:v${manifest.devDependencies['@playwright/test']}-noble`;
const playwright = [
  'exec',
  'playwright',
  'test',
  '--config',
  'playwright.screenshots.config.ts',
  ...process.argv.slice(2),
];

// The Playwright image sets this; the baselines are its rendering and no other platform's.
const inImage = process.env.PLAYWRIGHT_BROWSERS_PATH === '/ms-playwright';

const [command, ...args] = inImage
  ? ['pnpm', ...playwright]
  : [
      'docker',
      'run',
      '--rm',
      '--init',
      '--ipc=host',
      // CI's shared runners are amd64.
      '--platform=linux/amd64',
      `--volume=${process.cwd()}:/work`,
      '--volume=rebased-screenshots-modules:/work/node_modules',
      '--volume=rebased-screenshots-store:/store',
      '--workdir=/work',
      image,
      'sh',
      '-c',
      `npm i -g --silent ${manifest.packageManager} && pnpm install --frozen-lockfile --store-dir /store --reporter=silent && pnpm "$@"`,
      'sh',
      ...playwright,
    ];

const { status, error } = spawnSync(command, args, { stdio: 'inherit' });

if (error) throw error;
process.exit(status ?? 1);
