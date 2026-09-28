import { AN_ADDRESS, text } from './bounds';

/** Too long is refused, a scheme is coerced: a rejection fails `validate()` and the fork gets no site. */
export const httpUrlSchema = text(AN_ADDRESS).transform((url) => (/^https?:\/\//i.test(url) ? url : ''));
