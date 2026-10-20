import { CAPABILITY_LABELS, INSTANCE_CAPABILITIES, type RunCapabilities } from '~/shared/capabilities';
import { MERGE_REQUEST_VARIANTS } from '../merge_request/merge_request_variants';
import { ETLProcessor } from '../run/etl_processor';
import { ApiRequestError } from '../run/request_failure';
import { grantsAreFiltered, readTokenClass, type TokenClass } from '../token';
import { groupEpicProbe, issueBlockingProbe, issueEpicProbe, issueWeightProbe } from './capabilities_fetch';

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
} satisfies Record<string, ProbedField>;

type ProbeResults = Record<keyof typeof PROBES, boolean>;

interface CapabilityEvidence {
  fields: ProbeResults;
  tokenClass: TokenClass;
  publicOnly: boolean;
}

/** Introspection is not an oracle: it reports the unfiltered schema, and only the validator's rejection is true. */
export const fieldIsAbsent = (error: unknown, { typeName, fieldName }: ProbedField): boolean => {
  const cause = error instanceof Error ? error.cause : undefined;
  if (!(cause instanceof ApiRequestError)) {
    return false;
  }

  return cause.graphQLErrors.some(
    ({ extensions }) =>
      extensions.code === 'undefinedField' && extensions.typeName === typeName && extensions.fieldName === fieldName,
  );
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
});

export class CapabilityETLProcessor extends ETLProcessor<CapabilityEvidence, RunCapabilities> {
  readonly takes = [] as const;

  readonly gathers = 'probed_capabilities' as const;

  protected async extract(): Promise<CapabilityEvidence> {
    const names = Object.keys(PROBES) as (keyof typeof PROBES)[];
    const [present, tokenClass] = await Promise.all([
      Promise.all(names.map((name) => this.#isPresent(PROBES[name]))),
      readTokenClass(this.client, this.config.instanceUrl),
    ]);

    return {
      fields: Object.fromEntries(names.map((name, index) => [name, present[index]])) as ProbeResults,
      tokenClass,
      publicOnly: this.config.publicOnly,
    };
  }

  async #isPresent(field: ProbedField): Promise<boolean> {
    try {
      await this.client.fetchGql(field.document, { username: this.config.username });
      return true;
    } catch (error) {
      if (fieldIsAbsent(error, field)) {
        return false;
      }
      throw error;
    }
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
