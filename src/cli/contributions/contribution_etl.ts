import type { z } from 'zod';
import { withinTheYear } from '~/shared/years';
import { errorMessage, responseStatus, serverFailed, timedOut } from '../client';
import type { Approvals } from '../merge_request/merge_request_etl';
import type { ProjectInfo } from '../projects/project_info';
import type { Lookup } from '../publishability/verdicts';
import { type Budget, byMonth, type Days, dayOf } from '../run/batching';
import { ETLProcessor, type ETLProcessorOptions } from '../run/etl_processor';
import {
  CONTRIBUTIONS,
  type Contribution,
  type ContributionAction,
  type contributionsSchema,
} from './contribution_bucketing';
import { eventsUrl, type GitLabEvent } from './contribution_fetch';

const ON_AN_ISSUE = { opened: 'issueOpened', closed: 'issueClosed' } as const;

// What `Gitlab::ContributionsCalendar` counts, named as `Event#action_name` answers it.
const ACTIONS: Readonly<Record<string, Readonly<Record<string, ContributionAction>>>> = {
  Issue: ON_AN_ISSUE,
  WorkItem: ON_AN_ISSUE,
  MergeRequest: { opened: 'mergeRequestOpened', accepted: 'mergeRequestMerged', closed: 'mergeRequestClosed', approved: 'approved' }, // biome-ignore format: one target a line
};

const actionOf = ({ action_name, target_type }: GitLabEvent): ContributionAction | undefined => {
  if (['pushed to', 'pushed new', 'deleted'].includes(action_name)) return 'pushed';
  if (action_name === 'commented on') return 'commented';
  if (target_type === 'DesignManagement::Design') return 'design';
  return ACTIONS[target_type ?? '']?.[action_name];
};

const contributionOf = (event: GitLabEvent, year: number): ContributionAction | undefined =>
  event.project_id !== null && withinTheYear(event.created_at, year) ? actionOf(event) : undefined;

type Feature = keyof ProjectInfo['permissions'];

const SEEN_THROUGH: Readonly<Record<string, readonly Feature[]>> = {
  Issue: ['issues_access_level'],
  WorkItem: ['issues_access_level'],
  MergeRequest: ['merge_requests_access_level', 'repository_access_level'],
  Commit: ['repository_access_level'],
};

const restricted = (
  { note, target_type, target_id }: GitLabEvent,
  action: ContributionAction,
  project: ProjectInfo | undefined,
  publicIssues: ReadonlySet<string>,
): boolean => {
  const [on, id] = action === 'pushed' ? ['Commit', null] : note ? [note.noteable_type, note.noteable_id] : [target_type, target_id]; // biome-ignore format: one subject a line
  const features = SEEN_THROUGH[on ?? ''];

  return (
    (action === 'commented' && !(note?.confidential === false && note.internal === false)) ||
    features === undefined ||
    features.some((feature) => project?.permissions[feature] !== 'enabled') ||
    (features.includes('issues_access_level') && !publicIssues.has(`gid://gitlab/Issue/${id}`))
  );
};

export class ContributionETLProcessor extends ETLProcessor<Contribution[], z.infer<typeof contributionsSchema>> {
  readonly takes = ['issues'] as const;

  readonly gathers = 'contributions' as const;

  readonly #lookup: Pick<Lookup, 'projects'>;
  readonly #approvals: Approvals;

  constructor(options: ETLProcessorOptions & { lookup: Pick<Lookup, 'projects'>; approvals?: Approvals }) {
    super(options);
    this.#lookup = options.lookup;
    this.#approvals = options.approvals ?? new Map();
  }

  protected async extract(): Promise<Contribution[]> {
    const publicIssues = new Set(this.take('issues').publicIssues.map(({ id }) => id));
    const counted = this.upToAList(
      (await this.#walk()).flatMap((event) => {
        const action = contributionOf(event, this.config.year);
        return action ? [{ event, action }] : [];
      }),
    );
    for (const { event, action } of counted) {
      // An event's `target_id` is the id in the merge request's GraphQL global ID (gitlab.com, 2026-10-23).
      const target = `gid://gitlab/MergeRequest/${event.target_id}`;
      if (action === 'approved' && (this.#approvals.get(target) ?? '') < event.created_at) {
        this.#approvals.set(target, event.created_at);
      }
    }
    const ids = [...new Set(counted.map(({ event }) => String(event.project_id)))];
    const projects = new Map((await this.#lookup.projects(ids)).map((project, at) => [ids[at], project]));

    return counted.map(({ event, action }) => {
      const project = projects.get(String(event.project_id));
      return { action, createdAt: event.created_at, project, restricted: restricted(event, action, project, publicIssues) }; // biome-ignore format: one record a line
    });
  }

  async #walk(): Promise<GitLabEvent[]> {
    try {
      const { year } = this.config;
      return await byMonth(year, (month, { bound, hold }) =>
        this.#walkDays(month, { bound, hold: (event) => hold(event, contributionOf(event, year) !== undefined) }),
      );
    } catch (error) {
      if (![401, 403, 404].includes(responseStatus(error) ?? 0)) throw error;
      this.logger.warning(`GitLab refused the Events API, so no contributions are published: ${errorMessage(error)}`);
      return [];
    }
  }

  async #walkDays({ from, to }: Days, budget: Budget<GitLabEvent>): Promise<GitLabEvent[]> {
    const splittable = to - from > 1;
    let drained: { nodes: GitLabEvent[]; stopped: boolean };

    try {
      drained = await this.client.drainPages(eventsUrl(this.config, from, to), splittable, budget);
    } catch (error) {
      const middle = from + Math.floor((to - from) / 2);
      if (splittable && timedOut(error)) return this.#inParts(budget, { from: middle, to }, { from, to: middle });
      if (splittable || !serverFailed(error)) throw error;
      drained = { nodes: [], stopped: true };
    }

    const { nodes, stopped } = drained;
    const last = nodes.at(-1);
    if (stopped && !splittable) this.client.truncated.record('days of events');
    if (!stopped || !splittable || last === undefined) return nodes;

    const oldest = Math.min(Math.max(dayOf(last.created_at), from), to - 1);
    return [...nodes, ...(await this.#inParts(budget, { from: oldest, to: oldest + 1 }, { from, to: oldest }))];
  }

  async #inParts({ hold }: Budget<GitLabEvent>, ...parts: Days[]): Promise<GitLabEvent[]> {
    const walked: GitLabEvent[] = [];
    for (const part of parts.filter(({ from, to }) => from < to)) {
      walked.push(...(await this.#walkDays(part, { bound: () => {}, hold })));
    }
    return walked;
  }

  protected async transform(data: Contribution[]): Promise<z.infer<typeof contributionsSchema>> {
    const { publicBucket, privateBucket } = await this.buckets(data, CONTRIBUTIONS);

    return { publicContributions: publicBucket, privateContributions: privateBucket };
  }
}
