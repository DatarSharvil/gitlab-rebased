/** Vite inlines every one of these into whatever build read them. */
export const theRun = {
  year: import.meta.env.PUBLIC_GITLAB_YEAR,
  instanceUrl: import.meta.env.PUBLIC_GITLAB_INSTANCE_URL,
  lastUpdated: import.meta.env.PUBLIC_LAST_RUN_DATE,
  /** Drawn at build time with this run's subject and year in the picture, so it previews no other. */
  previewImage: '/rebased.png',
};
