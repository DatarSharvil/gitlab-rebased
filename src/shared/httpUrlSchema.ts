import { z } from 'zod';

/** Coerce, never reject: a rejection fails `validate()` and the fork gets no site. `z.url()` is this backwards. */
export const httpUrlSchema = z.string().transform((url) => (/^https?:\/\//i.test(url) ? url : ''));
