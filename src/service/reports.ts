import { narrowed } from '~/cli/narrowing';
import { PUBLISHED_DATA_DIR, type PublishedData, readPublishedData } from '~/cli/published_data';
import { sameUsername } from '~/shared/usernames';

/** Which report a URL asks for: `/<subject>/<year>`, as the path spells them. */
export interface Asked {
  readonly subject: string;
  readonly year: string;
}

/** What the store holds, and where. */
export interface Store {
  readonly directory: string;
  readonly year: string;
}

/**
 * One report, of the year the run that wrote it was given — so the year the service was built with
 * is the year it holds. A stored report carries its own once there is more than one.
 */
const onDisk = (): Store => {
  const year = import.meta.env.PUBLIC_GITLAB_YEAR;

  // Otherwise an unset year is a 404 for every subject, with nothing anywhere saying why.
  if (!year) throw new Error('PUBLIC_GITLAB_YEAR is unset, so the store cannot say what year it holds');
  return { directory: PUBLISHED_DATA_DIR, year };
};

/**
 * Narrowed here rather than by the route: what a route cannot get hold of, no page can publish.
 * The year is reconciled here for the same reason it is narrowed here — the islands filter records
 * by the year they are handed, so a report served under another year renders a complete, empty,
 * green page, and a page is the wrong place to notice that.
 */
export const reportFor = async (asked: Asked, store: Store = onDisk()): Promise<PublishedData | undefined> => {
  if (asked.year !== store.year) return undefined;

  const report = await readPublishedData(store.directory);

  return sameUsername(report.user_info.username, asked.subject) ? narrowed(report) : undefined;
};
