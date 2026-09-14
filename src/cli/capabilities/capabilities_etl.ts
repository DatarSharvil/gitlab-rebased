import type { z } from 'zod';
import { CAPABILITY_LABELS, type RunCapabilities, runCapabilitiesSchema } from '~/shared/capabilities';
import { ETLProcessor } from '../etl_processor';
import { ApiRequestError } from '../request_failure';
import { tokenIsGranular } from '../token';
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

/**
 * What the run measured about itself. The field probes read the instance's schema; `granularToken`
 * reads the token, and is the first cause that two colleagues on one instance can disagree about.
 */
interface CapabilityEvidence {
  fields: ProbeResults;
  granularToken: boolean;
}

/**
 * Introspection is not an oracle here: it reports the full unfiltered schema and disagrees with
 * the validator that rejects the query. The rejection is the only truthful signal, and it names
 * the type and field in `extensions` rather than in prose.
 */
export const fieldIsAbsent = (error: unknown, { typeName, fieldName }: ProbedField): boolean => {
  // A validation rejection is not retryable, so `#fetch` gives up after one attempt and the
  // structured errors sit exactly one cause down.
  const cause = error instanceof Error ? error.cause : undefined;
  if (!(cause instanceof ApiRequestError)) {
    return false;
  }

  return cause.graphQLErrors.some(
    ({ extensions }) =>
      extensions.code === 'undefinedField' && extensions.typeName === typeName && extensions.fieldName === fieldName,
  );
};

export const capabilitiesFrom = ({ fields, granularToken }: CapabilityEvidence): RunCapabilities => ({
  // Both are absent together on every CE instance measured. Requiring both means an instance
  // answering only one still takes the path that asks for neither.
  epics: fields.issueEpic && fields.groupEpic,
  // No epic connection filters by assignee — `Group.epics` rejects the argument and the REST
  // endpoint ignores it and answers with the whole group — so an assigned epic is reachable only
  // as a work item, and a granular token has every work item filtered out of a connection.
  assignedEpics: fields.issueEpic && fields.groupEpic && !granularToken,
  issueWeight: fields.issueWeight,
  issueBlocking: fields.issueBlocking,
  // `DiffStats` carries no `authorize_granular_token` directive, and `DiffStats`/`DiffStatsSummary`
  // are the only types in the schema carrying line counts, so a granular token has no route to
  // them at all — not in GraphQL, and not yet in REST while `repository_diff_stats_api` is off.
  diffStats: !granularToken,
});

/**
 * Whether one request can carry a hundred issues' links, rather than one issue's. Both halves are
 * measured rather than assumed: the field is an Experiment introduced in 17.8, so an older instance
 * rejects the whole query rather than the field, and a granular token has every node of the
 * connection nulled — `network_graph/queries/linked_issues.ts` says why.
 *
 * Deliberately not a published capability. Every entry in `RunCapabilities` is a statement about
 * what the report can show, and this is one about how many requests it takes to show it: both
 * classes of token end up with every link, so listing it beside the others would put "this run
 * cannot collect linked issues" in the job log of a run that collected all of them.
 */
export const batchedIssueLinks = ({ fields, granularToken }: CapabilityEvidence): boolean =>
  fields.issueLinkedWorkItems && !granularToken;

export class CapabilityETLProcessor extends ETLProcessor<CapabilityEvidence, RunCapabilities> {
  #evidence: CapabilityEvidence | undefined;

  /** Readable once `process` has resolved, which is the only moment anything has been measured. */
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
    const [present, granularToken] = await Promise.all([
      Promise.all(names.map((name) => this.#isPresent(PROBES[name]))),
      tokenIsGranular(this.client, this.config.instanceUrl),
    ]);

    this.#evidence = {
      fields: Object.fromEntries(names.map((name, index) => [name, present[index]])) as ProbeResults,
      granularToken,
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
      // A probe that never reached the instance has learned nothing. Answering `false` would
      // drop every epic from the report over one timed-out request.
      throw error;
    }
  }

  protected async transform(evidence: CapabilityEvidence): Promise<RunCapabilities> {
    const capabilities = capabilitiesFrom(evidence);

    const missing = Object.entries(CAPABILITY_LABELS)
      .filter(([name]) => !capabilities[name as keyof RunCapabilities])
      .map(([, label]) => label);

    // Neither sentence names a cause: the instance withholds three of these and the token
    // withholds the fourth, and only the run capability record knows which.
    if (missing.length === 0) {
      this.logger.success('Every field the report uses is available');
    } else {
      this.logger.warning(`This run cannot collect ${missing.join(', ')}; the report will say so`);
    }

    return capabilities;
  }
}
