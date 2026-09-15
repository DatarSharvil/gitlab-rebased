import { vi } from 'vitest';

// No public API sets the runtime's default locale after startup, so the spy redirects it to a real one.
export const speakingGerman = (): void => {
  const format = Date.prototype.toLocaleString;

  vi.spyOn(Date.prototype, 'toLocaleString').mockImplementation(function (this: Date, _locales, options) {
    return format.call(this, 'de-DE', options);
  });
};
