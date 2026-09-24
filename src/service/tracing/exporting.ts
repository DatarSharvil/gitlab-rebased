import { trace } from '@opentelemetry/api';
import { ExportResultCode } from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { defaultResource, detectResources, envDetector, resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor, type SpanExporter, TracerProvider } from '@opentelemetry/sdk-trace';
import { type Health, tracesHealth } from '../logging/health';

const watched = (exporter: SpanExporter, health: Health<unknown>): SpanExporter => ({
  export: (batch, done) =>
    exporter.export(batch, (result) => {
      if (result.code === ExportResultCode.SUCCESS) health.answered();
      else health.failed(result.error);
      done(result);
    }),
  shutdown: () => exporter.shutdown(),
});

const tracesAt = (endpoint: string | undefined): string | undefined =>
  endpoint ? `${endpoint.replace(/\/$/, '')}/v1/traces` : undefined;

/** No process or host detector: `process.command_args` of `pnpm store:gather` carries the subject's username. */
const resource = () =>
  defaultResource()
    .merge(resourceFromAttributes({ 'service.name': 'rebased' }))
    .merge(detectResources({ detectors: [envDetector] }));

export const tracingFor = (
  env: Record<string, string | undefined>,
  health: Health<unknown> = tracesHealth(),
): TracerProvider | undefined => {
  const token = env.REBASED_OBSERVABILITY_TOKEN;

  if (!token) return undefined;

  const exporter = new OTLPTraceExporter({
    url: tracesAt(env.OTEL_EXPORTER_OTLP_ENDPOINT),
    headers: { Authorization: `Bearer ${token}` },
  });

  return new TracerProvider({
    resource: resource(),
    spanProcessors: [new BatchSpanProcessor({ exporter: watched(exporter, health) })],
  });
};

const health = tracesHealth();

let started: TracerProvider | undefined;

export const startTracing = (env: Record<string, string | undefined> = process.env): void => {
  if (started !== undefined) return;
  started = tracingFor(env, health);
  if (started !== undefined) trace.setGlobalTracerProvider(started);
};

/** A batch waits on a timer, so a process about to end hands over what it holds first. */
export const endTracing = async (): Promise<void> => {
  await started?.shutdown().catch((cause: unknown) => health.failed(cause));
};
