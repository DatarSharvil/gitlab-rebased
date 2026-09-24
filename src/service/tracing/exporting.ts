import { trace } from '@opentelemetry/api';
import { ExportResultCode } from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { defaultResource, detectResources, envDetector, resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor, type SpanExporter, TracerProvider } from '@opentelemetry/sdk-trace';
import { type Health, theTracesHealth, tracesHealth } from '../logging/health';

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

/** OpenTelemetry's process detector sends `process.command_args`, and `pnpm store:gather`'s name its subject. */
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
    // Cloud Run sends SIGKILL 10 seconds after SIGTERM, and the exporter's default is to wait that long.
    timeoutMillis: 5000,
  });

  return new TracerProvider({
    resource: resource(),
    spanProcessors: [new BatchSpanProcessor({ exporter: watched(exporter, health) })],
  });
};

let started: TracerProvider | undefined;

export const startTracing = (env: Record<string, string | undefined> = process.env): void => {
  if (started !== undefined) return;
  started = tracingFor(env, theTracesHealth);
  if (started !== undefined) trace.setGlobalTracerProvider(started);
};

/** OpenTelemetry's batch processor exports on a timer, which a process that is ending does not wait for. */
export const endTracing = async (): Promise<void> => {
  await started?.shutdown().catch((cause: unknown) => theTracesHealth.failed(cause));
};
