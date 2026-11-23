import { CAPABILITY_LABELS, INSTANCE_CAPABILITIES, type RunCapabilities } from '~/shared/capabilities';
import type { Answered } from '../client';
import { MERGE_REQUEST_VARIANTS } from '../merge_request/merge_request_variants';
import { ETLProcessor } from '../run/etl_processor';
import { grantsAreFiltered, readTokenClass, type TokenClass } from '../token';
import {
  achievementCountsProbe,
  groupEpicProbe,
  issueBlockingProbe,
  issueEpicProbe,
  issueWeightProbe,
} from './capabilities_fetch';

interface ProbedField {
  document: string;
  typeName: string;
  fieldName: string;
}

const PROBES = {
  issueWeight: { document: issueWeightProbe, typeName: 'Issue', fieldName: 'weight' },
  issueEpic: { document: issueEpicProbe, typeName: 'Issue', fieldName: 'epic' },
  issueBlocking: { document: issueBlockingProbe, typeName: 'Issue', fieldName: 'blockedByIssues' },
  groupEpic: { document: groupEpicProbe, typeName: 'Group', fieldName: 'epic' },
  achievementCounts: { document: achievementCountsProbe, typeName: 'User', fieldName: 'achievementCounts' },
} satisfies Record<string, ProbedField>;

type ProbeResults = Record<keyof typeof PROBES, boolean>;

interface CapabilityEvidence {
  fields: ProbeResults;
  tokenClass: TokenClass;
  publicOnly: boolean;
}

/** Introspection is not an oracle: it reports the unfiltered schema, and only the validator's rejection is true. */
const isPresent = (answer: Answered, { typeName, fieldName }: ProbedField): boolean => {
  if ('data' in answer) {
    return true;
  }

  const absent = answer.error.graphQLErrors.some(
    ({ extensions }) =>
      extensions.code === 'undefinedField' && extensions.typeName === typeName && extensions.fieldName === fieldName,
  );
  if (absent) {
    return false;
  }
  throw answer.error;
};

const capabilitiesFrom = ({ fields, tokenClass, publicOnly }: CapabilityEvidence): RunCapabilities => ({
  // Both are absent together on every CE instance measured; requiring both fails closed if only one is.
  epics: fields.issueEpic && fields.groupEpic,
  assignedEpics: fields.issueEpic && fields.groupEpic && !grantsAreFiltered(tokenClass),
  issueWeight: fields.issueWeight,
  issueBlocking: fields.issueBlocking,
  // No `authorize_granular_token` on `DiffStats`, and no REST route while `repository_diff_stats_api` is off.
  diffStats: !grantsAreFiltered(tokenClass),
  privateWork: !publicOnly,
  // 19.6 brought this field, after the `achievements` flag was gone, and the grant a fine-grained token needs.
  achievements: fields.achievementCounts && !grantsAreFiltered(tokenClass),
});

export class CapabilityETLProcessor extends ETLProcessor<CapabilityEvidence, RunCapabilities> {
  readonly takes = [] as const;

  readonly gathers = 'probed_capabilities' as const;

  protected async extract(): Promise<CapabilityEvidence> {
    const names = Object.keys(PROBES) as (keyof typeof PROBES)[];
    const variables = { username: this.config.username };
    const [answers, tokenClass] = await Promise.all([
      this.client.fetchEnvelope(names.map((name) => ({ query: PROBES[name].document, variables }))),
      readTokenClass(this.client, this.config.instanceUrl),
    ]);

    return {
      fields: Object.fromEntries(names.map((name, at) => [name, isPresent(answers[at], PROBES[name])])) as ProbeResults,
      tokenClass,
      publicOnly: this.config.publicOnly,
    };
  }

  protected async transform(evidence: CapabilityEvidence): Promise<RunCapabilities> {
    const capabilities = capabilitiesFrom(evidence);

    const missing = INSTANCE_CAPABILITIES.filter((name) => !capabilities[name]).map((name) => CAPABILITY_LABELS[name]);

    if (missing.length === 0) {
      this.logger.success('Every field the report uses is available');
    } else {
      this.logger.warning(`This run does not collect ${missing.join(', ')}; the report will say so`);
    }

    return capabilities;
  }
}

const holds = (buckets: object): boolean => Object.values(buckets).some((records: unknown[]) => records.length > 0);

export class RunCapabilityETLProcessor extends ETLProcessor<RunCapabilities, RunCapabilities> {
  readonly takes = [
    'probed_capabilities',
    'contributions',
    'issues',
    ...MERGE_REQUEST_VARIANTS.map(({ file }) => file),
  ] as const;

  readonly gathers = 'run_capabilities' as const;

  protected async extract(): Promise<RunCapabilities> {
    const worked = ['issues' as const, ...MERGE_REQUEST_VARIANTS.map(({ file }) => file)].some((set) => holds(this.take(set))); // biome-ignore format: one line a set

    return { ...this.take('probed_capabilities'), activityEvents: holds(this.take('contributions')) || !worked };
  }

  protected async transform(capabilities: RunCapabilities): Promise<RunCapabilities> {
    if (!capabilities.activityEvents) {
      this.logger.warning('GitLab answered no contributions for a year with work in it; the report will say so');
    }
    return capabilities;
  }
}
