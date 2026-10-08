import type { Server } from 'node:http';
import { pathToFileURL } from 'node:url';
import { compressing } from '../compressing/compressing.ts';
import { securing } from '../securing/securing.ts';

interface Adapter {
  readonly startServer: () => { readonly server: { readonly server: Server } };
}

// `@astrojs/node` serves built files itself, before Astro's middleware, and starts on import unless told not to.
process.env.ASTRO_NODE_AUTOSTART = 'disabled';

const { startServer } = (await import(pathToFileURL('tmp/service/server/entry.mjs').href)) as Adapter;

compressing(securing(startServer().server.server));
