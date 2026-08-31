import { z } from 'zod';
import { ApiRequestError } from '../client';
import { ETLProcessor } from '../etl_processor';
import { groupEpicProbe, issueBlockingProbe, issueEpicProbe, issueWeightProbe } from './capabilities_fetch';

export const instanceCapabilitiesSchema = z
  .object({
    epics: z.boolean(),
    issueWeight: z.boolean(),
    issueBlocking: z.boolean(),
  })
  .strict();

export type InstanceCapabilities = z.infer<typeof instanceCapabilitiesSchema>;

/** What an EE instance answers, and what any test not about editions wants. */
export const EVERY_CAPABILITY: InstanceCapabilities = { epics: true, issueWeight: true, issueBlocking: true };

export const NO_CAPABILITY: InstanceCapabilities = { epics: false, issueWeight: false, issueBlocking: false };

export const CAPABILITY_LABELS: Record<keyof InstanceCapabilities, string> = {
  epics: 'epics',
  issueWeight: 'issue weight',
  issueBlocking: 'issue blocking relationships',
};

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

export const capabilitiesFrom = (probes: ProbeResults): InstanceCapabilities => ({
  // Both are absent together on every CE instance measured. Requiring both means an instance
  // answering only one still takes the path that asks for neither.
  epics: probes.issueEpic && probes.groupEpic,
  issueWeight: probes.issueWeight,
  issueBlocking: probes.issueBlocking,
});

export class CapabilityETLProcessor extends ETLProcessor<ProbeResults, InstanceCapabilities> {
  protected getProcessorName(): string {
    return 'instance_capabilities';
  }

  protected getSchema(): z.ZodObject {
    return instanceCapabilitiesSchema;
  }

  protected async extract(): Promise<ProbeResults> {
    const names = Object.keys(PROBES) as (keyof typeof PROBES)[];
    const present = await Promise.all(names.map((name) => this.#isPresent(PROBES[name])));

    return Object.fromEntries(names.map((name, index) => [name, present[index]])) as ProbeResults;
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

  protected async transform(probes: ProbeResults): Promise<InstanceCapabilities> {
    const capabilities = capabilitiesFrom(probes);

    const missing = Object.entries(CAPABILITY_LABELS)
      .filter(([name]) => !capabilities[name as keyof InstanceCapabilities])
      .map(([, label]) => label);

    if (missing.length === 0) {
      this.logger.success('This instance answers for every field the report uses');
    } else {
      this.logger.warning(`This instance does not provide ${missing.join(', ')}; the report will say so`);
    }

    return capabilities;
  }
}
