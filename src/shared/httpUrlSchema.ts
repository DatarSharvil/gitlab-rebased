import { z } from 'zod';

/**
 * A URL the site may navigate to; anything else becomes the empty string a redacted record already
 * carries. Coerce, never reject — a rejection fails `validate()`, which takes the whole run down and
 * leaves a fork owner with no site and no way to fix it. `z.url()` is not the modern spelling of
 * this: it accepts every scheme and rejects `''`, which is both failure modes backwards.
 */
export const httpUrlSchema = z.string().transform((url) => (/^https?:\/\//i.test(url) ? url : ''));
