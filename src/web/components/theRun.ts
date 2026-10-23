import { previewImageAt } from './sitePages';

/** Vite inlines every one of these into whatever build read them. */
export const theRun = {
  year: import.meta.env.PUBLIC_GITLAB_YEAR,
  instanceUrl: import.meta.env.PUBLIC_GITLAB_INSTANCE_URL,
  lastUpdated: import.meta.env.PUBLIC_LAST_RUN_DATE,
  previewImage: import.meta.env.SITE && previewImageAt(import.meta.env.SITE, '', import.meta.env.PUBLIC_LAST_RUN_DATE),
};
