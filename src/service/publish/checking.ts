import { z } from 'zod';
import { RequestCensus, UNSCOPED } from '~/cli/census';
import { around, GitLabApiClient, type GitLabTransport } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { MERGE_REQUEST_VARIANTS } from '~/cli/merge_request/merge_request_variants';
import { ISSUE, MERGE_REQUEST, type RecordKind } from '~/cli/publishability/privacy';
import { stripMarkupOpeners } from '~/cli/publishability/strip_markup';
import { Verdicts } from '~/cli/publishability/verdicts';
import type { Pause } from '~/cli/rate_limit';
import { Gathered } from '~/cli/run/gathered';
import { ApiRequestError } from '~/cli/run/request_failure';
import { UserDetailsETLProcessor } from '~/cli/user_info/user_details_etl';
import { userInfoSchema } from '~/cli/user_info/user_schema';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
import { sameUsername } from '~/shared/usernames';
import { itemised } from '~/web/projections/population';
import { SAYS_NOTHING } from '../logging/serviceLog';
import type { PublicReport } from '../serving/publicReport';
import { anAddress, subjectIdOf, type Viewing } from '../serving/viewing';
import { recordsReturned } from './records';

const PUBLISH_CHECK = 'REBASED_PUBLISH_CHECK';

export const publishesChecked = (env: Record<string, string | undefined> = process.env): boolean =>
  env[PUBLISH_CHECK] === 'on';

export const CHECK_WITHIN_MS = 30_000;

const PAST_THE_DEADLINE = new ApiRequestError('The publish check ran out of time', { status: 408 });

const until = (instance: GitLabTransport, deadline: AbortSignal): GitLabTransport =>
  around(instance, (send, signal) =>
    deadline.aborted ? Promise.reject(PAST_THE_DEADLINE) : send(AbortSignal.any([signal, deadline])),
  );

const A_PROJECT = /^gid:\/\/gitlab\/Project\/\d+$/;

const claimsIn = (report: PublicReport): (readonly [string, RecordKind])[] => [
  ...itemised(report.issues).map(({ projectId }) => [projectId, ISSUE] as const),
  ...MERGE_REQUEST_VARIANTS.flatMap(({ file }) =>
    itemised(report[file]).map(({ projectId }) => [projectId, MERGE_REQUEST] as const),
  ),
];

const subjectSchema = z.object({
  id: z.number().int().positive(),
  username: z.string().min(1),
  name: z.string(),
  avatar_url: z.string().nullish(),
  web_url: z.string(),
  created_at: z.string(),
  bio: z.string().nullish(),
});

const DISAGREES = { refused: 'instance disagrees' } as const;

export type Checked = { readonly report: PublicReport; readonly requests: number } | typeof DISAGREES;

const checking = async (
  instance: GitLabTransport,
  sender: Viewing,
  report: PublicReport,
  year: number,
): Promise<{ readonly report: PublicReport } | typeof DISAGREES> => {
  const { instanceUrl } = sender;
  const config: ETLConfig = { instanceUrl, username: sender.viewer.username, year, publicOnly: true };
  const client = new GitLabApiClient(SAYS_NOTHING, instance);
  const verdicts = new Verdicts(client, SAYS_NOTHING, config);
  const claims = claimsIn(report);

  if (claims.some(([projectId]) => !A_PROJECT.test(projectId))) return DISAGREES;

  const claimedPublic = async (): Promise<boolean> => {
    const found = await verdicts.lookup.projects(claims.map(([projectId]) => projectId));
    const classified = await Promise.all(
      claims.map(([projectId, kind], at) => {
        const project = found[at];

        return verdicts.classifyAll(kind, [
          { confidential: false, projectPath: project?.fullPath, projectId, groupRef: project?.group?.fullPath },
        ]);
      }),
    );

    return classified.every(([verdict]) => !verdict.isPrivate);
  };

  const [classified, returned] = await Promise.all([
    claimedPublic(),
    recordsReturned(report, anAddress(instanceUrl) ?? '', {
      asking: { client, logger: SAYS_NOTHING },
      classifier: verdicts,
    }),
  ]);

  if (!classified || !returned) return DISAGREES;

  const who = subjectSchema.parse(await client.fetchRest(`${instanceUrl}/api/v4/users/${sender.viewer.id}`));

  if (!sameUsername(who.username, sender.viewer.username)) return DISAGREES;

  const gathered = new Gathered();

  for (const file of ['issues', 'epics', 'reviewed_merge_requests', 'authored_merge_requests'] as const) {
    gathered.add(file, report[file]);
  }

  const userDetails = await new UserDetailsETLProcessor({
    client,
    logger: SAYS_NOTHING,
    config,
    gathered,
    classifier: verdicts,
    scope: UNSCOPED,
  }).process();

  const userInfo = userInfoSchema.parse(
    stripMarkupOpeners({
      id: subjectIdOf(who.id),
      username: who.username,
      name: who.name,
      avatarUrl: instanceAvatarUrl(who.avatar_url ?? null, instanceUrl),
      webUrl: who.web_url,
      joinedAt: who.created_at,
      bio: who.bio ?? '',
    }).value,
  );

  return { report: { ...report, user_info: userInfo, user_details: userDetails } };
};

export interface Asking {
  readonly transport: GitLabTransport;
  readonly pause: Pause;
}

export const checkedAgainst = async (
  { transport, pause }: Asking,
  sender: Viewing,
  report: PublicReport,
  year: number,
): Promise<Checked> => {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), CHECK_WITHIN_MS);
  const late = new Promise<never>((_, reject) => {
    deadline.signal.addEventListener('abort', () => reject(PAST_THE_DEADLINE), { once: true });
  });

  const census = new RequestCensus(UNSCOPED);
  const asking = census.counting(pause.through(until(transport, deadline.signal), { abandoned: deadline.signal }));

  try {
    const checked = await Promise.race([checking(asking, sender, report, year), late]);

    return 'refused' in checked ? checked : { ...checked, requests: census.total };
  } finally {
    clearTimeout(timer);
  }
};
