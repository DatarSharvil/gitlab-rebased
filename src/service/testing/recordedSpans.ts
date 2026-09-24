import { trace } from '@opentelemetry/api';
import { InMemorySpanExporter, type ReadableSpan, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace';

const exporter = new InMemorySpanExporter();

let registered = false;

export const recordedSpans = (): (() => ReadableSpan[]) => {
  if (!registered) {
    registered = trace.setGlobalTracerProvider(
      new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] }),
    );
  }
  exporter.reset();

  return () => exporter.getFinishedSpans();
};

export const readable = ({ name, attributes, status, events, links }: ReadableSpan) => ({
  name,
  attributes,
  status,
  events,
  links,
});
