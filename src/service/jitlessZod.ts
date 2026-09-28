import { z } from 'zod/v4';

// zod probes `new Function` as its first object schema is built, and the policy refuses eval.
if (!import.meta.env.SSR) z.config({ jitless: true });

export * from 'zod/v4';
export { z as default };
