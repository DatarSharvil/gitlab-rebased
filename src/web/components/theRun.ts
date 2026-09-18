/**
 * What the run that wrote the report on this build's disk recorded about itself, and the card the
 * build drew from it. No published file carries any of it, so a fork build is told instead — and
 * Vite inlines every one of these, which is why nothing a service route reaches may read them:
 * a page rendering one renders whoever the service happened to be built for. A service takes the
 * same four off the report and the row it was found in.
 */
export const theRun = {
  year: import.meta.env.PUBLIC_GITLAB_YEAR,
  instanceUrl: import.meta.env.PUBLIC_GITLAB_INSTANCE_URL,
  lastUpdated: import.meta.env.PUBLIC_LAST_RUN_DATE,
  /** Drawn at build time with this run's subject and year in the picture, so it previews no other. */
  previewImage: '/rebased.png',
};
