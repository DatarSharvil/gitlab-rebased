import type { AstroLoggerDestination } from 'astro';
import { serviceStarted } from './lifecycle';
import { log, scrubbed } from './serviceLog';

/** `@astrojs/node` says this once its server is listening, and nothing else here knows when that is. */
const LISTENING = /^Server listening on\b/;

/** Astro's `logger.entrypoint`: the server bundles it, and the `astro` command, unable to load TypeScript, skips it. */
export default function astroLog(): AstroLoggerDestination {
  return {
    write: ({ level, message }) => {
      if (level === 'warn' || level === 'error')
        log.write('Astro reported', { astro_level: level, astro_said: scrubbed(message) });
      else if (level === 'info' && LISTENING.test(message)) void serviceStarted();
    },
  };
}
