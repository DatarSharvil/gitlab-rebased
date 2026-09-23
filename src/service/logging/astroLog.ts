import type { AstroLoggerDestination, AstroLoggerLevel } from 'astro';
import { type Severity, serviceLog } from './serviceLog';

const SEVERITIES: Record<Exclude<AstroLoggerLevel, 'silent'>, Severity> = {
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
};

const COLOURED = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
const ADDRESS = /\b(https?:\/\/[^\s/?#]+)[^\s]*/g;
/** How `@astrojs/node` names the request a failure was met in: its path, which here spells a username. */
const RENDERING = /\b(render(?:ing)?) \/\S*/g;

const scrubbed = (message: string): string =>
  message.replace(COLOURED, '').replace(ADDRESS, '$1').replace(RENDERING, '$1 <withheld>');

/** Astro's `logger.entrypoint`: the server bundles it, and the `astro` command, unable to load TypeScript, skips it. */
export default function astroLog(): AstroLoggerDestination {
  const log = serviceLog();

  return {
    write: ({ level, message }) => {
      if (level !== 'silent') log.at(SEVERITIES[level], scrubbed(message));
    },
  };
}
