import type { z } from 'zod';
import { CAPABILITY_LABELS, type RunCapabilities, runCapabilitiesSchema } from '~/shared/capabilities';
import { ETLProcessor } from '../run/etl_processor';
import { ApiRequestError } from '../run/request_failure';
import { grantsAreFiltered, readTokenClass, type TokenClass } from '../token';
import {
  groupEpicProbe,
  issueBlockingProbe,
  issueEpicProbe,
  issueLinkedWorkItemsProbe,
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
  issueLinkedWorkItems: { document: issueLinkedWorkItemsProbe, typeName: 'Issue', fieldName: 'linkedWorkItems' },
  groupEpic: { document: groupEpicProbe, typeName: 'Group', fieldName: 'epic' },
} satisfies Record<string, ProbedField>;

type ProbeResults = Record<keyof typeof PROBES, boolean>;

/** `tokenClass` is why two colleagues on one instance can disagree about what a run can collect. */
interface CapabilityEvidence {
  fields: ProbeResults;
  tokenClass: TokenClass;
  /** The one piece of evidence no probe can supply: the run was told what to gather before it asked. */
  publicOnly: boolean;
}

/** Introspection is not an oracle: it reports the unfiltered schema, and only the validator's rejection is true. */
export const fieldIsAbsent = (error: unknown, { typeName, fieldName }: ProbedField): boolean => {
  // A validation rejection is not retryable, so the structured errors sit exactly one cause down.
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
  // An assigned epic is reachable only as a work item, and a granular scope filters every work item out.
  assignedEpics: fields.issueEpic && fields.groupEpic && !grantsAreFiltered(tokenClass),
  issueWeight: fields.issueWeight,
  issueBlocking: fields.issueBlocking,
  // No `authorize_granular_token` on `DiffStats`, and no REST route while `repository_diff_stats_api` is off.
  diffStats: !grantsAreFiltered(tokenClass),
  privateWork: !publicOnly,
});

/** An Experiment since 17.8. Not a published capability: every token class ends up with every link anyway. */
export const batchedIssueLinks = ({ fields, tokenClass }: CapabilityEvidence): boolean =>
  fields.issueLinkedWorkItems && !grantsAreFiltered(tokenClass);

export class CapabilityETLProcessor extends ETLProcessor<CapabilityEvidence, RunCapabilities> {
  #evidence: CapabilityEvidence | undefined;

  get batchedIssueLinks(): boolean {
    if (this.#evidence === undefined) {
      throw new Error('The run has not probed what its token and instance can answer yet.');
    }

    return batchedIssueLinks(this.#evidence);
  }

  protected getProcessorName(): string {
    return 'run_capabilities';
  }

  protected getSchema(): z.ZodObject {
    return runCapabilitiesSchema;
  }

  protected async extract(): Promise<CapabilityEvidence> {
    const names = Object.keys(PROBES) as (keyof typeof PROBES)[];
    const [present, tokenClass] = await Promise.all([
      Promise.all(names.map((name) => this.#isPresent(PROBES[name]))),
      readTokenClass(this.client, this.config.instanceUrl),
    ]);

    this.#evidence = {
      fields: Object.fromEntries(names.map((name, index) => [name, present[index]])) as ProbeResults,
      tokenClass,
      publicOnly: this.config.publicOnly,
    };
    return this.#evidence;
  }

  async #isPresent(field: ProbedField): Promise<boolean> {
    try {
      await this.client.fetchGql(field.document, { username: this.config.username });
      return true;
    } catch (error) {
      if (fieldIsAbsent(error, field)) {
        return false;
      }
      // A probe that never reached the instance has learned nothing; `false` would drop every epic.
      throw error;
    }
  }

  protected async transform(evidence: CapabilityEvidence): Promise<RunCapabilities> {
    const capabilities = capabilitiesFrom(evidence);

    const missing = Object.entries(CAPABILITY_LABELS)
      .filter(([name]) => !capabilities[name as keyof RunCapabilities])
      .map(([, label]) => label);

    // Neither sentence names a cause: only the run capability record knows which of these was withheld.
    if (missing.length === 0) {
      this.logger.success('Every field the report uses is available');
    } else {
      this.logger.warning(`This run does not collect ${missing.join(', ')}; the report will say so`);
    }

    return capabilities;
  }
}
