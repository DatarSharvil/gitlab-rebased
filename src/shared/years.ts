/**
 * `Date.UTC` maps 0-99 onto 1900-1999, so `25` and `0025` would silently report on 1925 rather
 * than fail. No published file carries the year either, and every island filters its records by
 * the one it is handed — so a value that is nearly a year builds a page that is entirely empty.
 */
const A_YEAR = /^[1-9]\d{3}$/;

export const isYear = (value: string): boolean => A_YEAR.test(value);
