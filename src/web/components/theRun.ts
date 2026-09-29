/** Vite inlines every one of these into whatever build read them. */
export const theRun = {
  year: import.meta.env.PUBLIC_GITLAB_YEAR,
  instanceUrl: import.meta.env.PUBLIC_GITLAB_INSTANCE_URL,
  lastUpdated: import.meta.env.PUBLIC_LAST_RUN_DATE,
  previewImage: '/rebased.png',
};
