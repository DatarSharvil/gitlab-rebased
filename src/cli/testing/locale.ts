import { vi } from 'vitest';

/**
 * Puts the suite in a non-English locale until the mocks are restored, so a figure that formats a
 * date can be asked what a reader outside an English runtime sees.
 *
 * `Date.prototype.toLocaleString` reads the runtime's default locale, which no public API sets
 * after startup, so the spy redirects the default to a real one and ICU formats the names for it.
 */
export const speakingGerman = (): void => {
  const format = Date.prototype.toLocaleString;

  vi.spyOn(Date.prototype, 'toLocaleString').mockImplementation(function (this: Date, _locales, options) {
    return format.call(this, 'de-DE', options);
  });
};
