import { AN_ADDRESS, text } from './bounds';

export const httpUrlSchema = text(AN_ADDRESS).transform((url) => (/^https?:\/\//i.test(url) ? url : ''));
