import type { Server } from 'node:http';
import { pathToFileURL } from 'node:url';
import { securing } from '../securing/securing.ts';

interface Adapter {
  readonly startServer: () => { readonly server: { readonly server: Server } };
}

// `@astrojs/node` serves built files itself, before Astro's middleware, and starts on import unless told not to.
process.env.ASTRO_NODE_AUTOSTART = 'disabled';

const built = pathToFileURL('tmp/service/server/entry.mjs');
const { startServer } = (await import(built.href)) as Adapter;

securing(startServer().server.server);
